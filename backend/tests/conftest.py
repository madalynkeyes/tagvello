"""Shared test setup: a test database, a fake Kroger client, and a test client."""

import os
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
from app.deps import get_kroger
from app.auth import get_current_user
from app.kroger import KrogerError,KrogerProduct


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

    def get_product(self,product_id,location_id):
        #record every call
        self.calls.append((product_id, location_id))
        #pretend Kroger timed out
        if location_id in self.fail_at:
            raise KrogerError(f"fake failure at store {location_id}")
        #not sold at this store
        if location_id not in self.prices:
            return None
        #the product at this store's price
        return KrogerProduct(
            product_id=product_id,
            upc=f"upc-{product_id}",
            brand="Test Brand",
            description="Test Cheddar",
            size="2 lb",
            category="Dairy",
            image_url=None,
            regular_price=self.prices[location_id],
            promo_price=None,
            location_id=location_id)


@pytest.fixture
def fake_kroger():
    # create a FakeKroger, put it in app.dependency_overrides[get_kroger]
    # yield it, then clear app.dependency_overrides
    fake = FakeKroger()
    app.dependency_overrides[get_kroger] = lambda: fake
    yield fake
    app.dependency_overrides.clear()


# 5. Test client
@pytest.fixture
def client(fake_kroger):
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
    #read the 4 seed stores so tests can use store_ids[0], store_ids[1], etc.
    rows = conn.execute("SELECT external_location_id FROM stores ORDER BY id").fetchall()
    return [row["external_location_id"] for row in rows]