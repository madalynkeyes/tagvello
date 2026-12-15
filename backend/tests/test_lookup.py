"""GET /products/lookup: live prices for one product at every store."""
from decimal import Decimal

from tests.conftest import make_walmart_item

KROGER_ID = "0001111050158"     # Kroger's id is the UPC without its check digit


def sell_at_smiths(fake_kroger, store_ids):
    fake_kroger.upc_for[KROGER_ID] = KROGER_ID
    fake_kroger.prices = {store_ids[0]: Decimal("4.99"), store_ids[1]: Decimal("4.49")}


def lookup(client, **params):
    return client.get("/products/lookup", params=params)


def test_needs_an_id(client):
    assert lookup(client).status_code == 422


def test_unknown_product_is_404(client):
    assert lookup(client, kroger_product_id="999").status_code == 404


def test_prices_at_every_store_cheapest_first(client, fake_kroger, fake_walmart, store_ids):
    sell_at_smiths(fake_kroger, store_ids)
    fake_walmart.add(make_walmart_item(price="3.97"))
    body = lookup(client, kroger_product_id=KROGER_ID).json()
    assert [s["price"] for s in body["stores"][:3]] == ["3.97", "4.49", "4.99"]
    assert all(s["price"] is None for s in body["stores"][3:])
    assert len(body["stores"]) == len(store_ids) + 1      # every Smith's + Walmart.com


def test_walmart_item_finds_the_smiths_product(client, fake_kroger, fake_walmart, store_ids):
    sell_at_smiths(fake_kroger, store_ids)
    fake_walmart.add(make_walmart_item(item_id="555"))
    assert lookup(client, walmart_item_id="555").json()["kroger_product_id"] == KROGER_ID


def test_one_store_or_walmart_failing_still_answers(client, fake_kroger, fake_walmart, store_ids):
    sell_at_smiths(fake_kroger, store_ids)
    fake_kroger.fail_at = {store_ids[0]}
    fake_walmart.fail = True
    response = lookup(client, kroger_product_id=KROGER_ID)
    assert response.status_code == 200
    assert response.json()["stores"][0]["price"] == "4.49"