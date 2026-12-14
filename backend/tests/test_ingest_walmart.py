"""The daily Walmart.com price check (worker/ingest.py: ingest_walmart)."""

import os
from dataclasses import replace
from decimal import Decimal

import psycopg
import pytest

from app.pricing import start_run
from tests.conftest import make_walmart_item
from worker.ingest import ingest_walmart


@pytest.fixture
def worker_conn():
    """The worker uses plain tuple rows and commits itself, unlike the tests' `conn`."""
    with psycopg.connect(os.environ["DATABASE_URL"]) as c:
        yield c


def add_walmart_products(conn, walmart_store_id, count):
    """`count` products, each with a Walmart.com listing for item ids "1", "2", ..."""
    retailer_id = conn.execute(
        "SELECT retailer_id FROM stores WHERE id = %s", (walmart_store_id,)
    ).fetchone()["retailer_id"]
    for n in range(1, count + 1):
        product_id = conn.execute(
            "INSERT INTO products (name, gtin) VALUES (%s, %s) RETURNING id", (f"Item {n}", f"{n:012d}")
        ).fetchone()["id"]
        conn.execute(
            "INSERT INTO listings (product_id, retailer_id, store_id, external_product_id) VALUES (%s, %s, %s, %s)",
            (product_id, retailer_id, walmart_store_id, str(n)),
        )


def saved_prices(conn):
    return conn.execute(
        "SELECT l.external_product_id AS item_id, po.regular_price, po.source "
        "FROM price_observations po JOIN listings l ON po.listing_id = l.id ORDER BY l.id"
    ).fetchall()


def test_prices_saved_in_batches_of_20(conn, worker_conn, fake_walmart, walmart_store_id):
    add_walmart_products(conn, walmart_store_id, 25)
    for n in range(1, 26):
        fake_walmart.add(make_walmart_item(item_id=str(n), upc=f"{n:012d}", price="2.00"))
    run_id = start_run(worker_conn)

    checked, failures = ingest_walmart(worker_conn, fake_walmart, run_id)

    assert (checked, failures) == (25, 0)
    assert [len(b) for b in fake_walmart.batches] == [20, 5]          # 2 API calls, not 25
    assert {row["source"] for row in saved_prices(conn)} == {"walmart_api"}


def test_item_walmart_didnt_return_is_a_failure(conn, worker_conn, fake_walmart, walmart_store_id):
    add_walmart_products(conn, walmart_store_id, 2)
    fake_walmart.add(make_walmart_item(item_id="1", upc="000000000001", price="2.50"))   # "2" is gone
    run_id = start_run(worker_conn)

    checked, failures = ingest_walmart(worker_conn, fake_walmart, run_id)

    assert (checked, failures) == (1, 1)
    assert [(r["item_id"], r["regular_price"]) for r in saved_prices(conn)] == [("1", Decimal("2.50"))]


def test_not_shippable_is_still_priced(conn, worker_conn, fake_walmart, walmart_store_id):
    add_walmart_products(conn, walmart_store_id, 1)
    fake_walmart.add(make_walmart_item(item_id="1", upc="000000000001", price="3.17", in_stock=False))
    run_id = start_run(worker_conn)

    assert ingest_walmart(worker_conn, fake_walmart, run_id) == (1, 0)
    assert [r["regular_price"] for r in saved_prices(conn)] == [Decimal("3.17")]


def test_walmart_down_fails_the_batch_not_the_run(conn, worker_conn, fake_walmart, walmart_store_id):
    add_walmart_products(conn, walmart_store_id, 3)
    fake_walmart.fail = True
    run_id = start_run(worker_conn)

    checked, failures = ingest_walmart(worker_conn, fake_walmart, run_id)   # no exception

    assert (checked, failures) == (0, 3)
    assert saved_prices(conn) == []


def test_smiths_listings_not_sent_to_walmart(conn, worker_conn, fake_walmart, client, fake_kroger, store_ids):
    fake_kroger.upc_for["0001"] = "0001111050158"
    for store in store_ids:
        fake_kroger.prices[store] = Decimal("4.99")
    client.post("/watchlist", json={"kroger_product_id": "0001"})            # Smith's listings only
    run_id = start_run(worker_conn)

    assert ingest_walmart(worker_conn, fake_walmart, run_id) == (0, 0)
    assert fake_walmart.batches == []


def test_outside_seller_gets_no_price(conn, worker_conn, fake_walmart, walmart_store_id):
    add_walmart_products(conn, walmart_store_id, 2)
    fake_walmart.add(make_walmart_item(item_id="1", upc="000000000001", price="3.17"))
    fake_walmart.add(replace(make_walmart_item(item_id="2", upc="000000000002", price="17.99"), sold_by_walmart=False))
    run_id = start_run(worker_conn)

    assert ingest_walmart(worker_conn, fake_walmart, run_id) == (1, 1)
    assert [r["item_id"] for r in saved_prices(conn)] == ["1"]
