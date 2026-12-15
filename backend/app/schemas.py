"""Shapes of the JSON the API sends and receives.

FastAPI checks incoming JSON against these and uses them to build /docs.
Prices are Decimal so money is never a float; they're sent as strings like "8.49".
"""

from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, Field


# --- products -----------------------------------------------------------------

class SearchResult(BaseModel):
    kroger_product_id: str | None     # None = only Walmart has it
    walmart_item_id: str | None = None
    walmart_price: Decimal | None = None
    walmart_url: str | None = None
    upc: str | None
    name: str
    brand: str | None
    size: str | None
    image_url: str | None
    regular_price: Decimal | None
    promo_price: Decimal | None
    price: Decimal | None              # what you'd pay: promo if on sale, else regular


class StorePrice(BaseModel):
    store_id: int
    city: str | None
    store_name: str | None = None      # e.g. "Provo Smith's", "Walmart.com"
    retailer: str | None = None        # e.g. "Smith's", "Walmart"
    is_online: bool = False            # true = a website (Walmart.com), not a building
    url: str | None = None             # the listing's product page, when the retailer gives one
    price: Decimal
    regular_price: Decimal
    promo_price: Decimal | None
    observed_at: datetime
    product_id: int


class PricePoint(BaseModel):
    """One dot on the price-history chart."""
    store_id: int
    city: str | None
    store_name: str | None = None      # e.g. "Provo Smith's", "Walmart.com"
    retailer: str | None = None        # e.g. "Smith's", "Walmart"
    is_online: bool = False            # true = a website (Walmart.com), not a building
    price: Decimal
    observed_at: datetime


class ListingLink(BaseModel):
    """A link to a product's page at one store, whether or not Tagvello has a price there."""
    store_id: int
    url: str


class Store(BaseModel):
    """One store Tagvello checks."""
    store_id: int
    name: str
    city: str | None
    retailer: str
    is_online: bool


class DealStats(BaseModel):
    """Query 5 for one product at one store."""
    store_id: int
    city: str | None
    store_name: str | None = None      # e.g. "Provo Smith's", "Walmart.com"
    retailer: str | None = None        # e.g. "Smith's", "Walmart"
    is_online: bool = False            # true = a website (Walmart.com), not a building
    price: Decimal
    avg_30d: Decimal
    low_30d: Decimal
    high_30d: Decimal
    pct_vs_avg: Decimal
    is_lowest_30d: bool
    regular_price: Decimal
    promo_price: Decimal | None
    on_sale: bool
    n_obs: int
    first_seen: datetime
    recommendation: str
    product_id: int

class LookupPrice(BaseModel):
    store_id: int
    city: str | None
    store_name: str
    retailer: str
    is_online: bool
    url: str | None = None
    price: Decimal | None            # None = not sold there, or no trusted price
    regular_price: Decimal | None
    promo_price: Decimal | None


class ProductLookup(BaseModel):
    product_id: int | None           # set if Tagvello already has this product
    kroger_product_id: str | None
    walmart_item_id: str | None
    name: str
    brand: str | None
    size: str | None
    image_url: str | None
    stores: list[LookupPrice]        # one per store, cheapest first, no-price last


# --- watchlist ------------------------------------------------------------------

class WatchlistAdd(BaseModel):
    kroger_product_id: str = Field(description="kroger_product_id from a search result")


class WatchlistItem(BaseModel):
    product_id: int
    name: str
    brand: str | None
    size: str | None
    image_url: str | None
    best_price: Decimal | None         # cheapest latest price across stores
    best_store: str | None             # city of that store (NULL for an online store)
    best_store_name: str | None = None # full name of that store, e.g. "Provo Smith's" or "Walmart.com"
    last_checked_at: datetime | None


# --- alerts ---------------------------------------------------------------------

class AlertCreate(BaseModel):
    target_price: Decimal = Field(gt=0, max_digits=10, decimal_places=2)


class AlertToggle(BaseModel):
    enabled: bool


class AlertRule(BaseModel):
    id: int
    product_id: int
    target_price: Decimal
    enabled: bool
    created_at: datetime


# --- profile ----------------------------------------------------------------------

class Me(BaseModel):
    """The signed-in user's profile page."""
    email: str
    created_at: datetime
    emails_enabled: bool
    items_tracked: int
    alerts_on: int
    emails_sent: int


class MeSettings(BaseModel):
    emails_enabled: bool
