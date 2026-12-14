"""
Walmart I/O Affiliate API adapter.

Turns Walmart's JSON into small, typed records (like kroger.py does) and hides the
request signing and retries.

    client = WalmartClient.from_env()
    item = client.get_by_upc("078742370217")
    print(item.name, item.sale_price)

Prices are walmart.com online prices, not prices at a particular store.

Auth: every request carries four headers. WM_SEC.AUTH_SIGNATURE is the private key's
RSA-SHA256 signature of "consumerId\\ntimestamp\\nkeyVersion\\n", base64-encoded.
A signature is only good for about 3 minutes, so a new one is made per request.
"""

from __future__ import annotations

import base64
import os
import time
from dataclasses import dataclass
from decimal import Decimal
from pathlib import Path
from typing import Any

from app.upc import to_upca

import requests
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding
from cryptography.hazmat.primitives.asymmetric.rsa import RSAPrivateKey

DEFAULT_BASE_URL = "https://developer.api.walmart.com/api-proxy/service/affil/product/v2"
RETRY_STATUSES = {429, 500, 502, 503, 504}


class WalmartError(RuntimeError):
    """The Walmart API returned an error we couldn't recover from."""


@dataclass(frozen=True)
class WalmartItem:
    """One walmart.com item."""

    item_id: str                    # Walmart itemId -> listings.external_product_id
    upc: str | None                 # UPC-A as Walmart sends it (compare with to_upca)
    name: str                       # -> products.name
    brand: str | None
    size: str | None
    category: str | None            # categoryPath, e.g. "Food/Dairy/Cheese"
    image_url: str | None
    sale_price: Decimal | None      # what you'd pay on walmart.com right now
    msrp: Decimal | None            # list price; often missing, not a "regular price" history
    in_stock: bool | None           # None = Walmart didn't say. False is common for groceries
                                    # that Walmart won't ship but sells in stores.
    url: str | None
    offer_type: str | None = None   # e.g. ONLINE_AND_STORE, STORE_ONLY
    sold_by_walmart: bool = True    # False = an outside "marketplace" seller has the listing,
                                    # often at a much higher shipped price (cereal $6.99 + $5.99 shipping)


# --- helpers -----------------------------------------------------------------


def _money(value: Any) -> Decimal | None:
    """Prices come as JSON numbers. Go through str() so 8.49 stays exactly 8.49."""
    if value is None or value == "":
        return None
    amount = Decimal(str(value))
    return amount if amount > 0 else None


def product_page(item_id: Any) -> str:
    """The plain walmart.com product page for an item id."""
    return f"https://www.walmart.com/ip/{item_id}"


def parse_item(data: dict) -> WalmartItem:
    stock = data.get("stock")
    return WalmartItem(
        item_id=str(data["itemId"]),
        upc=data.get("upc"),
        name=data.get("name") or "",
        brand=data.get("brandName"),
        size=data.get("size"),
        category=data.get("categoryPath"),
        image_url=data.get("largeImage") or data.get("mediumImage") or data.get("thumbnailImage"),
        sale_price=_money(data.get("salePrice")),
        msrp=_money(data.get("msrp")),
        in_stock=None if stock is None else stock.lower() == "available",
        # Not productUrl/productTrackingUrl: those are affiliate tracking links that need an
        # Impact publisher ID filled in, and without one they lead nowhere.
        url=product_page(data["itemId"]),
        offer_type=data.get("offerType"),
        sold_by_walmart=data.get("marketplace") is False or data.get("sellerInfo") == "Walmart.com",
    )


def load_private_key(pem: bytes) -> RSAPrivateKey:
    """Accepts both PEM styles openssl makes ("BEGIN PRIVATE KEY" and "BEGIN RSA PRIVATE KEY")."""
    key = serialization.load_pem_private_key(pem, password=None)
    if not isinstance(key, RSAPrivateKey):
        raise WalmartError("The Walmart private key must be an RSA key")
    return key


def sign(private_key: RSAPrivateKey, consumer_id: str, timestamp: str, key_version: str) -> str:
    """Base64 RSA-SHA256 signature of the three header values, each followed by a newline."""
    message = f"{consumer_id}\n{timestamp}\n{key_version}\n".encode()
    signature = private_key.sign(message, padding.PKCS1v15(), hashes.SHA256())
    return base64.b64encode(signature).decode()


# --- HTTP client -------------------------------------------------------------


class WalmartClient:
    def __init__(
        self,
        consumer_id: str,
        private_key: RSAPrivateKey,
        key_version: str = "1",
        base_url: str = DEFAULT_BASE_URL,
        session: requests.Session | None = None,
        max_retries: int = 3,
        timeout: float = 15,
    ):
        self.consumer_id = consumer_id
        self.private_key = private_key
        self.key_version = str(key_version)
        self.base_url = base_url.rstrip("/")
        self.session = session or requests.Session()
        self.max_retries = max_retries
        self.timeout = timeout

    @classmethod
    def from_env(cls) -> "WalmartClient":
        """Reads WALMART_CONSUMER_ID, WALMART_KEY_VERSION, and the private key from either
        WALMART_PRIVATE_KEY_B64 (base64 of the .pem file; used in Lambda) or
        WALMART_PRIVATE_KEY_PATH (path to the .pem file; easiest locally)."""
        consumer_id = os.getenv("WALMART_CONSUMER_ID")
        if not consumer_id:
            raise WalmartError("WALMART_CONSUMER_ID must be set")
        if os.getenv("WALMART_PRIVATE_KEY_B64"):
            pem = base64.b64decode(os.environ["WALMART_PRIVATE_KEY_B64"])
        elif os.getenv("WALMART_PRIVATE_KEY_PATH"):
            pem = Path(os.environ["WALMART_PRIVATE_KEY_PATH"]).expanduser().read_bytes()
        else:
            raise WalmartError("Set WALMART_PRIVATE_KEY_PATH (local) or WALMART_PRIVATE_KEY_B64 (cloud)")
        return cls(
            consumer_id,
            load_private_key(pem),
            os.getenv("WALMART_KEY_VERSION", "1"),
            os.getenv("WALMART_BASE_URL", DEFAULT_BASE_URL),
        )

    def _headers(self) -> dict[str, str]:
        timestamp = str(int(time.time() * 1000))   # milliseconds
        return {
            "WM_CONSUMER.ID": self.consumer_id,
            "WM_CONSUMER.INTIMESTAMP": timestamp,
            "WM_SEC.KEY_VERSION": self.key_version,
            "WM_SEC.AUTH_SIGNATURE": sign(self.private_key, self.consumer_id, timestamp, self.key_version),
            "Accept": "application/json",
        }

    def _get(self, path: str, params: dict | None = None) -> dict:
        """GET with retries on 429/5xx. A 404 means "no such item" and returns {}."""
        for attempt in range(self.max_retries + 1):
            resp = self.session.get(
                f"{self.base_url}{path}", headers=self._headers(), params=params, timeout=self.timeout
            )
            if resp.status_code == 200:
                return resp.json()
            if resp.status_code == 404:
                return {}
            if resp.status_code in RETRY_STATUSES and attempt < self.max_retries:
                retry_after = resp.headers.get("Retry-After")
                time.sleep(float(retry_after) if retry_after and retry_after.isdigit() else 2**attempt)
                continue
            raise WalmartError(f"GET {path} failed ({resp.status_code}): {resp.text[:200]}")
        raise WalmartError(f"GET {path} failed after {self.max_retries} retries")

    # --- public methods -------------------------------------------------------

    def get_item(self, item_id: str) -> WalmartItem | None:
        body = self._get(f"/items/{item_id}")
        return parse_item(body) if body.get("itemId") else None

    def get_items(self, item_ids: list[str]) -> list[WalmartItem]:
        """Up to 20 items per call, so the daily price check can batch."""
        items: list[WalmartItem] = []
        for i in range(0, len(item_ids), 20):
            body = self._get("/items", {"ids": ",".join(item_ids[i : i + 20])})
            items += [parse_item(d) for d in body.get("items", [])]
        return items

    def get_by_upc(self, upc: str) -> WalmartItem | None:
        """Look up by UPC (Kroger or Walmart style). Returns None if Walmart doesn't sell it.
        Walmart answers an unknown UPC with a 400 "not found", not a 404."""
        upca = to_upca(upc)
        if not upca:
            return None
        try:
            body = self._get("/items", {"upc": upca})
        except WalmartError as e:
            if "(400)" in str(e):
                return None
            raise
        # Walmart sometimes answers with a similar item that has a different UPC
        # (asking for one product's code returned "Fresh Banana, Each"). Only an exact
        # UPC match counts, or a store-brand Smith's product could get a Walmart price
        # for something else entirely.
        for data in body.get("items", []):
            item = parse_item(data)
            if to_upca(item.upc) == upca:
                return item
        return None

    def search(self, query: str, limit: int = 10) -> list[WalmartItem]:
        body = self._get("/search", {"query": query, "numItems": limit})
        return [parse_item(d) for d in body.get("items", [])]
