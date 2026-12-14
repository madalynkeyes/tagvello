"""Links from a listing to the store's product page (Smith's and Walmart.com)."""

import os
from decimal import Decimal

import psycopg
import pytest

from app.pricing import start_run
from tests.conftest import make_walmart_item
from worker.ingest import ingest_smiths, ingest_walmart

SMITHS_PAGE = "https://www.smithsfoodanddrug.com/p/test-cheddar/0001"


@pytest.fixture
def worker_conn():
    with psycopg.connect(os.environ["DATABASE_URL"]) as c:
        yield c


def urls(conn, retailer):
    return {
        r["url"]
        for r in conn.execute(
            "SELECT l.url FROM listings l JOIN retailers r ON r.id = l.retailer_id WHERE r.name = %s", (retailer,)
        ).fetchall()
    }


def test_tracking_saves_smiths_page(client, conn, fake_kroger, store_ids):
    for store in store_ids:
        fake_kroger.prices[store] = Decimal("4.99")

    client.post("/watchlist", json={"kroger_product_id": "0001"})

    assert urls(conn, "Smith's") == {SMITHS_PAGE}          # same page for every Smith's store


def test_daily_check_fills_in_missing_smiths_links(client, conn, worker_conn, fake_kroger, store_ids):
    for store in store_ids:
        fake_kroger.prices[store] = Decimal("4.99")
    client.post("/watchlist", json={"kroger_product_id": "0001"})
    conn.execute("UPDATE listings SET url = NULL")         # like listings saved before links existed

    ingest_smiths(worker_conn, fake_kroger, start_run(worker_conn))

    assert urls(conn, "Smith's") == {SMITHS_PAGE}


def test_daily_check_fixes_old_walmart_links(client, conn, worker_conn, fake_kroger, fake_walmart, store_ids):
    fake_kroger.upc_for["0001"] = "0001111050158"
    for store in store_ids:
        fake_kroger.prices[store] = Decimal("4.99")
    fake_walmart.add(make_walmart_item(item_id="555", upc="011110501585"))
    client.post("/watchlist", json={"kroger_product_id": "0001"})
    conn.execute(
        "UPDATE listings SET url = 'https://goto.walmart.com/c/|PUBID|/x' "
        "WHERE retailer_id = (SELECT id FROM retailers WHERE name = 'Walmart')"
    )

    ingest_walmart(worker_conn, fake_walmart, start_run(worker_conn))

    assert urls(conn, "Walmart") == {"https://www.walmart.com/ip/555"}
