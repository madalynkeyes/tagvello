"""Product search: merging Smith's and Walmart results by UPC."""
from dataclasses import replace
from decimal import Decimal

from app.kroger import KrogerProduct
from app.routers.products import merge_results
from tests.conftest import make_walmart_item


def make_kroger_product(upc="0001111050158"):   # same product as make_walmart_item()
    return KrogerProduct(
        product_id="0001", upc=upc, brand="Test Brand", description="Test Cheddar",
        size="2 lb", category="Dairy", image_url=None,
        regular_price=Decimal("4.99"), promo_price=None, location_id="1",
    )


def test_same_upc_becomes_one_result():
    results = merge_results([make_kroger_product()], [make_walmart_item(price="3.97")])
    assert len(results) == 1
    assert results[0].price == Decimal("4.99")
    assert results[0].walmart_price == Decimal("3.97")


def test_search_still_works_when_walmart_is_down(client, fake_kroger, fake_walmart):
    fake_kroger.search_results = [make_kroger_product()]
    fake_walmart.fail = True
    response = client.get("/products/search", params={"q": "cheddar"})
    assert response.status_code == 200
    assert len(response.json()) == 1


def test_walmart_only_item_is_included():
    results = merge_results([], [make_walmart_item(price="3.97")])
    assert len(results) == 1
    assert results[0].kroger_product_id is None


def test_outside_seller_is_skipped():
    item = replace(make_walmart_item(), sold_by_walmart=False)
    assert merge_results([],[item]) == []

def test_missing_upcs_do_not_match():
    results = merge_results([make_kroger_product(upc=None)], [make_walmart_item(upc=None)])
    assert len(results) == 1
    assert results[0].walmart_item_id is None