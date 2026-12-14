"""Walmart.com listings when a product is added to the watchlist.

Covers: UPC-A saved on tracking, only Smith's stores sent to Kroger, and the
Walmart.com listing (sold / not sold / Walmart down / upsert).
"""

from decimal import Decimal

import pytest

from app.catalog import add_walmart_listing
from tests.conftest import make_walmart_item

KROGER_ID = "0001"
KROGER_UPC = "0001111050158"      # 13 digits, no check digit (Kroger style)
UPCA = "011110501585"             # the same product as UPC-A


@pytest.fixture
def priced_everywhere(fake_kroger, store_ids):
    """Every Smith's store sells KROGER_ID, with a real-looking UPC."""
    fake_kroger.upc_for[KROGER_ID] = KROGER_UPC
    for i, store in enumerate(store_ids):
        fake_kroger.prices[store] = Decimal("4.99") + i


def walmart_listing_count(conn, walmart_store_id):
    return conn.execute(
        "SELECT count(*) AS n FROM listings WHERE store_id = %s", (walmart_store_id,)
    ).fetchone()["n"]


# --- tracking ---------------------------------------------------------------


def test_track_saves_upca(client, conn, priced_everywhere):
    response = client.post("/watchlist", json={"kroger_product_id": KROGER_ID})
    assert response.status_code == 201

    product_id = response.json()["product_id"]
    gtin = conn.execute("SELECT gtin FROM products WHERE id = %s", (product_id,)).fetchone()["gtin"]
    assert gtin == UPCA                               # 12 digits, not Kroger's 13


def test_online_store_not_sent_to_kroger(client, fake_kroger, priced_everywhere, store_ids):
    client.post("/watchlist", json={"kroger_product_id": KROGER_ID})

    called_locations = {location for _, location in fake_kroger.calls}
    assert "online" not in called_locations
    assert called_locations <= set(store_ids)         # Smith's stores only


def test_not_at_any_smiths_is_404_not_503(client, fake_kroger):
    # No prices set and no failures: Kroger says "not sold" at every Smith's store.
    response = client.post("/watchlist", json={"kroger_product_id": KROGER_ID})

    # Before the store-query fix, asking Kroger about "online" counted as a failure (503).
    assert response.status_code == 404


# --- Walmart.com listing ----------------------------------------------------


def test_walmart_sells_it_adds_listing(client, conn, fake_walmart, priced_everywhere, walmart_store_id):
    fake_walmart.add(make_walmart_item(item_id="555", upc=UPCA, price="3.97"))

    response = client.post("/watchlist", json={"kroger_product_id": KROGER_ID})
    assert response.status_code == 201

    rows = conn.execute(
        "SELECT external_product_id, url FROM listings WHERE store_id = %s", (walmart_store_id,)
    ).fetchall()
    assert rows == [{"external_product_id": "555", "url": "https://www.walmart.com/ip/555"}]
    assert fake_walmart.calls == [KROGER_UPC]          # one lookup, with the UPC the router had


def test_walmart_doesnt_sell_it_no_listing(client, conn, fake_walmart, priced_everywhere, walmart_store_id):
    # fake_walmart.items is empty: Walmart doesn't sell it (like a Kroger store brand)
    response = client.post("/watchlist", json={"kroger_product_id": KROGER_ID})

    assert response.status_code == 201
    assert walmart_listing_count(conn, walmart_store_id) == 0


def test_walmart_down_still_adds(client, conn, fake_walmart, priced_everywhere, walmart_store_id):
    fake_walmart.fail = True

    response = client.post("/watchlist", json={"kroger_product_id": KROGER_ID})

    assert response.status_code == 201                 # Walmart being down never blocks the add
    watchlist = client.get("/watchlist").json()
    assert [item["product_id"] for item in watchlist] == [response.json()["product_id"]]
    assert walmart_listing_count(conn, walmart_store_id) == 0


def test_add_walmart_listing_twice_same_row(conn, walmart_store_id):
    product_id = conn.execute(
        "INSERT INTO products (name, gtin) VALUES ('Test Cheddar', %s) RETURNING id", (UPCA,)
    ).fetchone()["id"]
    item = make_walmart_item(item_id="555", upc=UPCA)

    first = add_walmart_listing(conn, product_id, item)
    second = add_walmart_listing(conn, product_id, item)

    assert first == second
    assert walmart_listing_count(conn, walmart_store_id) == 1


def test_add_walmart_listing_updates_url(conn, walmart_store_id):
    product_id = conn.execute(
        "INSERT INTO products (name, gtin) VALUES ('Test Cheddar', %s) RETURNING id", (UPCA,)
    ).fetchone()["id"]
    add_walmart_listing(conn, product_id, make_walmart_item(item_id="555", url="https://old.example"))

    add_walmart_listing(conn, product_id, make_walmart_item(item_id="555", url="https://new.example"))

    url = conn.execute("SELECT url FROM listings WHERE store_id = %s", (walmart_store_id,)).fetchone()["url"]
    assert url == "https://new.example"               # DO UPDATE SET url = EXCLUDED.url
