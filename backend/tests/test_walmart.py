"""Walmart adapter tests. No network: signing, parsing, and UPC handling only."""

import base64
from decimal import Decimal

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import padding, rsa

from app.walmart import WalmartClient, WalmartError, parse_item, sign
from app.upc import to_upca


def test_signature_verifies_with_public_key():
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    sig = sign(key, "consumer-123", "1700000000000", "1")
    # Walmart checks it the same way, with the public key you uploaded
    key.public_key().verify(
        base64.b64decode(sig),
        b"consumer-123\n1700000000000\n1\n",
        padding.PKCS1v15(),
        hashes.SHA256(),
    )


def test_headers_include_all_four():
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    headers = WalmartClient("consumer-123", key)._headers()
    assert headers["WM_CONSUMER.ID"] == "consumer-123"
    assert headers["WM_SEC.KEY_VERSION"] == "1"
    assert len(headers["WM_CONSUMER.INTIMESTAMP"]) == 13          # milliseconds
    assert headers["WM_SEC.AUTH_SIGNATURE"]


def test_parse_item():
    item = parse_item({
        "itemId": 10450114, "name": "Great Value Mild Cheddar, 32 oz", "upc": "078742370217",
        "brandName": "Great Value", "salePrice": 8.47, "msrp": 0, "stock": "Available",
        "largeImage": "https://i5.walmartimages.com/x.jpg", "categoryPath": "Food/Dairy/Cheese",
    })
    assert item.item_id == "10450114"
    assert item.sale_price == Decimal("8.47")
    assert item.msrp is None                       # 0 means "no list price"
    assert item.in_stock is True
    assert item.image_url.endswith("x.jpg")


def test_parse_item_missing_fields():
    item = parse_item({"itemId": "1"})
    assert item.sale_price is None
    assert item.in_stock is None
    assert item.name == ""


def test_to_upca_kroger_adds_check_digit():
    # Kroger brand: 0 | 11110 | 50158, check digit 5
    assert to_upca("0001111050158") == "011110501585"


def test_to_upca_matches_kroger_and_walmart():
    assert to_upca("0001111050158") == to_upca("011110501585")
    assert to_upca("11110501585") == "011110501585"          # Walmart sometimes drops leading zeros
    assert to_upca(None) is None
    assert to_upca("") is None


class FakeResponse:
    def __init__(self, status, text=""):
        self.status_code, self.text, self.headers = status, text, {}


class FakeSession:
    def __init__(self, response):
        self.response, self.params = response, None

    def get(self, url, headers, params, timeout):
        self.params = params
        return self.response


def test_get_by_upc_not_found_400_returns_none():
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    session = FakeSession(FakeResponse(400, '{"errors":[{"message":"UPC not found"}]}'))
    client = WalmartClient("c", key, session=session)
    assert client.get_by_upc("0001111050158") is None
    assert session.params == {"upc": "011110501585"}           # sent as UPC-A


def test_other_errors_still_raise():
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    client = WalmartClient("c", key, session=FakeSession(FakeResponse(403, "forbidden")), max_retries=0)
    try:
        client.get_by_upc("011110501585")
        assert False, "expected WalmartError"
    except WalmartError:
        pass
