"""Shared test setup: a test database, fake Kroger and Walmart clients, and a test client."""

import os
from decimal import Decimal
from pathlib import Path

from fastapi.testclient import TestClient
import psycopg
import pytest
from dotenv import load_dotenv
from psycopg.rows import dict_row

# 1. Point the app at the test database BEFORE importing it
load_dotenv(Path(__file__).resolve().parents[2] / ".env")   # repo-root .env
test_url = os.getenv("TEST_DATABASE_URL")
if not test_url or not test_url.endswith("_test"):
    pytest.exit("TEST_DATABASE_URL must be set and point at a *_test database")
os.environ["DATABASE_URL"] = test_url

from app.main import app            # imported after, on purpose
from app.deps import get_kroger, get_walmart
from app.auth import get_current_user
from app.kroger import KrogerError,KrogerProduct
from app.upc import to_upca
from app.walmart import WalmartError, WalmartItem


# 2. Clean database before every test
@pytest.fixture(autouse=True)
def clean_db():
    with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
        conn.execute(
        """
        TRUNCATE products, listings, price_observations, ingestion_runs, users 
        RESTART IDENTITY CASCADE 
        """
        )
    


# 3. A connection for arranging and checking data in tests
@pytest.fixture
def conn():
    with psycopg.connect(os.environ["DATABASE_URL"], autocommit=True, row_factory=dict_row) as c:
        yield c
    # connect with autocommit=True and row_factory=dict_row
    # yield it, and it closes after the test


# 4. Fake Kroger client
class FakeKroger:
    # prices: store location id -> price
    # calls: a list that records every get_product call
    # get_product(product_id, location_id) -> KrogerProduct or None
    def __init__(self):
        self.prices = {}
        self.calls = []
        self.fail_at = set()
        self.upc_for = {}      # product id -> UPC to return (default "upc-<id>")

    def get_product(self,product_id,location_id):
        #record every call
        self.calls.append((product_id, location_id))
        #Kroger rejects location ids that aren't store numbers (e.g. Walmart.com's "online")
        if not location_id.isdigit():
            raise KrogerError(f"invalid locationId {location_id}")
        #pretend Kroger timed out
        if location_id in self.fail_at:
            raise KrogerError(f"fake failure at store {location_id}")
        #not sold at this store
        if location_id not in self.prices:
            return None
        #the product at this store's price
        return KrogerProduct(
            product_id=product_id,
            upc=self.upc_for.get(product_id, f"upc-{product_id}"),
            brand="Test Brand",
            description="Test Cheddar",
            size="2 lb",
            category="Dairy",
            image_url=None,
            regular_price=self.prices[location_id],
            promo_price=None,
            location_id=location_id,
            page_path=f"/p/test-cheddar/{product_id}")
    
    def search_products(self,term,location_id,limit=10):
        return self.search_results[:limit]


@pytest.fixture
def fake_kroger():
    # create a FakeKroger, put it in app.dependency_overrides[get_kroger]
    # yield it, then clear app.dependency_overrides
    fake = FakeKroger()
    app.dependency_overrides[get_kroger] = lambda: fake
    yield fake
    app.dependency_overrides.clear()


# 4b. Fake Walmart client
def make_walmart_item(item_id="555", upc="011110501585", price="3.97", url=None, in_stock=True):
    """A WalmartItem with sensible defaults, so tests only set what they care about."""
    return WalmartItem(
        item_id=item_id,
        upc=upc,
        name="Test Cheddar",
        brand="Test Brand",
        size="2 lb",
        category="Food/Dairy/Cheese",
        image_url=None,
        sale_price=Decimal(price),
        msrp=None,
        in_stock=in_stock,
        url=url or f"https://www.walmart.com/ip/{item_id}",
    )


class FakeWalmart:
    # items: UPC-A -> WalmartItem (anything missing = Walmart doesn't sell it)
    # calls: every UPC passed to get_by_upc, as given
    # batches: every list of item ids passed to get_items (the daily check)
    # fail:  True = pretend Walmart is down
    def __init__(self):
        self.items = {}
        self.calls = []
        self.batches = []
        self.fail = False

    def add(self, item):
        self.items[to_upca(item.upc)] = item

    def get_by_upc(self, upc):
        self.calls.append(upc)
        if self.fail:
            raise WalmartError("fake Walmart outage")
        return self.items.get(to_upca(upc))

    def get_items(self, item_ids):
        self.batches.append(list(item_ids))
        if self.fail:
            raise WalmartError("fake Walmart outage")
        return [item for item in self.items.values() if item.item_id in item_ids]

    def search(self,query,limit=10):
        if self.fail:
            raise WalmartError("fake Walmart outage")
        return self.search_results[:limit]

    def get_item(self, item_id):
        if self.fail:
            raise WalmartError("fake Walmart outage")
        return next((i for i in self.items.values() if i.item_id == item_id), None)


@pytest.fixture
def fake_walmart():
    fake = FakeWalmart()
    app.dependency_overrides[get_walmart] = lambda: fake
    yield fake
    app.dependency_overrides.pop(get_walmart, None)


# 5. Test client
@pytest.fixture
def client(fake_kroger, fake_walmart):
    return TestClient(app)


# 6. Act as a different user
@pytest.fixture
def login_as(conn):
    def _login(sub):
        user = conn.execute(
            """
            INSERT INTO users (cognito_sub, email)
            VALUES (%s, %s)
            ON CONFLICT (cognito_sub) DO UPDATE SET email = EXCLUDED.email
            RETURNING id, email
            """,(sub, f"{sub}@test.local")
            ).fetchone()
        app.dependency_overrides[get_current_user] = lambda: user
        return user
    yield _login
    app.dependency_overrides.pop(get_current_user,None)
    # return a function that takes a cognito_sub and overrides
    # get_current_user to return that user

# 7. The fake needs a real store id to have a price
@pytest.fixture
def store_ids(conn):
    # read the seeded Smith's stores (the ones Kroger answers for) so tests can use
    # store_ids[0], store_ids[1], etc. Walmart.com is left out on purpose.
    rows = conn.execute(
        """
        SELECT s.external_location_id
        FROM stores s
        JOIN retailers r ON s.retailer_id = r.id
        WHERE r.name = 'Smith''s'
        ORDER BY s.id
        """
    ).fetchall()
    return [row["external_location_id"] for row in rows]


# 8. Tagvello's id for the Walmart.com store
@pytest.fixture
def walmart_store_id(conn):
    return conn.execute(
        "SELECT s.id FROM stores s JOIN retailers r ON s.retailer_id = r.id WHERE r.name = 'Walmart' AND s.is_online"
    ).fetchone()["id"]