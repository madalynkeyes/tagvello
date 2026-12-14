"""Walmart prices: how a Walmart answer becomes a price observation."""

from dataclasses import replace
from decimal import Decimal

import pytest

from app.pricing import quote_from_kroger, quote_from_walmart
from tests.conftest import make_walmart_item

KROGER_ID = "0001"
KROGER_UPC = "0001111050158"
UPCA = "011110501585"


@pytest.fixture
def smiths_at_499(fake_kroger, store_ids):
    """Every Smith's store sells KROGER_ID for $4.99."""
    fake_kroger.upc_for[KROGER_ID] = KROGER_UPC
    for store in store_ids:
        fake_kroger.prices[store] = Decimal("4.99")


def walmart_observations(conn, walmart_store_id):
    return conn.execute(
        """
        SELECT po.regular_price, po.promo_price, po.source
        FROM price_observations po
        JOIN listings l ON po.listing_id = l.id
        WHERE l.store_id = %s
        """,
        (walmart_store_id,),
    ).fetchall()


# --- quote_from_walmart / quote_from_kroger (no database) ----------------------


def test_walmart_sale_price_is_the_regular_price():
    quote = quote_from_walmart(make_walmart_item(price="3.97"))
    assert quote.regular_price == Decimal("3.97")
    assert quote.promo_price is None
    assert quote.source == "walmart_api"


def test_walmart_msrp_is_ignored():
    # A list price above the sale price must not turn into a fake "sale".
    item = replace(make_walmart_item(price="3.97"), msrp=Decimal("9.99"))
    quote = quote_from_walmart(item)
    assert quote.regular_price == Decimal("3.97")
    assert quote.promo_price is None


def test_walmart_out_of_stock_has_no_quote():
    assert quote_from_walmart(make_walmart_item(in_stock=False)) is None


def test_walmart_unknown_stock_still_has_quote():
    # in_stock=None means Walmart didn't say; only a definite "not available" is skipped.
    item = replace(make_walmart_item(), in_stock=None)
    assert quote_from_walmart(item) is not None


def test_no_walmart_item_has_no_quote():
    assert quote_from_walmart(None) is None


def test_kroger_quote_keeps_promo_and_source(fake_kroger):
    fake_kroger.prices["70600136"] = Decimal("4.99")
    product = replace(fake_kroger.get_product("0001", "70600136"), promo_price=Decimal("3.49"))
    quote = quote_from_kroger(product)
    assert (quote.regular_price, quote.promo_price, quote.source) == (Decimal("4.99"), Decimal("3.49"), "kroger_api")
    assert quote_from_kroger(None) is None


# --- first prices when adding to the watchlist ---------------------------------


def test_first_walmart_price_saved(client, conn, fake_walmart, smiths_at_499, walmart_store_id):
    fake_walmart.add(make_walmart_item(item_id="555", upc=UPCA, price="3.97"))

    response = client.post("/watchlist", json={"kroger_product_id": KROGER_ID})

    assert response.status_code == 201
    assert walmart_observations(conn, walmart_store_id) == [
        {"regular_price": Decimal("3.97"), "promo_price": None, "source": "walmart_api"}
    ]
    assert fake_walmart.calls == [KROGER_UPC]          # priced without a second Walmart call


def test_walmart_cheapest_is_best_price(client, fake_walmart, smiths_at_499):
    fake_walmart.add(make_walmart_item(item_id="555", upc=UPCA, price="3.97"))

    response = client.post("/watchlist", json={"kroger_product_id": KROGER_ID})

    assert response.json()["best_price"] == "3.97"


def test_smiths_prices_marked_kroger(client, conn, fake_walmart, smiths_at_499, walmart_store_id, store_ids):
    fake_walmart.add(make_walmart_item(item_id="555", upc=UPCA, price="3.97"))

    client.post("/watchlist", json={"kroger_product_id": KROGER_ID})

    rows = conn.execute(
        """
        SELECT po.source, count(*) AS n
        FROM price_observations po
        JOIN listings l ON po.listing_id = l.id
        GROUP BY po.source
        """
    ).fetchall()
    assert {r["source"]: r["n"] for r in rows} == {"kroger_api": len(store_ids), "walmart_api": 1}


def test_out_of_stock_walmart_gets_no_price(client, conn, fake_walmart, smiths_at_499, walmart_store_id):
    fake_walmart.add(make_walmart_item(item_id="555", upc=UPCA, in_stock=False))

    response = client.post("/watchlist", json={"kroger_product_id": KROGER_ID})

    assert response.status_code == 201
    assert walmart_observations(conn, walmart_store_id) == []
    # the listing exists, so the nightly ingest can price it once it's back in stock
    listing = conn.execute(
        "SELECT last_checked_at FROM listings WHERE store_id = %s", (walmart_store_id,)
    ).fetchone()
    assert listing["last_checked_at"] is None


def test_readd_makes_no_walmart_price_twice(client, conn, fake_walmart, smiths_at_499, walmart_store_id):
    fake_walmart.add(make_walmart_item(item_id="555", upc=UPCA, price="3.97"))

    client.post("/watchlist", json={"kroger_product_id": KROGER_ID})
    client.post("/watchlist", json={"kroger_product_id": KROGER_ID})

    assert len(walmart_observations(conn, walmart_store_id)) == 1
