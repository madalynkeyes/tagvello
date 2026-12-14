"""Store names, retailers and the online flag in the API, which the website uses for its labels."""

from decimal import Decimal

from tests.conftest import make_walmart_item

KROGER_ID = "0001"
KROGER_UPC = "0001111050158"
UPCA = "011110501585"


def track_with_walmart(client, fake_kroger, fake_walmart, store_ids, walmart_price="3.97"):
    fake_kroger.upc_for[KROGER_ID] = KROGER_UPC
    for store in store_ids:
        fake_kroger.prices[store] = Decimal("4.99")
    fake_walmart.add(make_walmart_item(item_id="555", upc=UPCA, price=walmart_price))
    response = client.post("/watchlist", json={"kroger_product_id": KROGER_ID})
    assert response.status_code == 201
    return response.json()


def test_list_stores_physical_first_then_online(client, store_ids):
    stores = client.get("/products/stores").json()

    assert [s["is_online"] for s in stores] == [False] * len(store_ids) + [True]
    assert stores[-1] == {
        "store_id": stores[-1]["store_id"], "name": "Walmart.com", "city": None,
        "retailer": "Walmart", "is_online": True,
    }
    assert {s["retailer"] for s in stores[:-1]} == {"Smith's"}
    assert "North Ogden" in {s["city"] for s in stores}


def test_store_prices_carry_labels_and_walmart_url(client, fake_kroger, fake_walmart, store_ids):
    item = track_with_walmart(client, fake_kroger, fake_walmart, store_ids)

    stores = client.get(f"/products/{item['product_id']}/stores").json()

    walmart = stores[0]                                   # cheapest first
    assert (walmart["store_name"], walmart["retailer"], walmart["is_online"], walmart["city"]) == (
        "Walmart.com", "Walmart", True, None)
    assert walmart["url"] == "https://www.walmart.com/ip/555"
    provo = next(s for s in stores if s["city"] == "Provo")
    assert (provo["store_name"], provo["retailer"], provo["is_online"]) == ("Provo Smith's", "Smith's", False)
    assert provo["url"] == "https://www.smithsfoodanddrug.com/p/test-cheddar/0001"


def test_history_carries_labels(client, fake_kroger, fake_walmart, store_ids):
    item = track_with_walmart(client, fake_kroger, fake_walmart, store_ids)

    history = client.get(f"/products/{item['product_id']}/history").json()

    assert {p["store_name"] for p in history} >= {"Walmart.com", "Provo Smith's"}
    assert all("is_online" in p and "retailer" in p for p in history)


def test_watchlist_best_store_name_when_walmart_is_cheapest(client, fake_kroger, fake_walmart, store_ids):
    item = track_with_walmart(client, fake_kroger, fake_walmart, store_ids, walmart_price="3.97")

    assert item["best_price"] == "3.97"
    assert item["best_store"] is None                     # an online store has no city
    assert item["best_store_name"] == "Walmart.com"


def test_watchlist_best_store_name_when_smiths_is_cheapest(client, fake_kroger, fake_walmart, store_ids):
    item = track_with_walmart(client, fake_kroger, fake_walmart, store_ids, walmart_price="9.99")

    assert item["best_store_name"].endswith("Smith's")
    assert item["best_store"] in item["best_store_name"]  # city still filled for physical stores


def test_links_include_walmart_without_a_price(client, conn, fake_kroger, fake_walmart, store_ids, walmart_store_id):
    from dataclasses import replace
    fake_kroger.upc_for[KROGER_ID] = KROGER_UPC
    for store in store_ids:
        fake_kroger.prices[store] = Decimal("4.99")
    fake_walmart.add(replace(make_walmart_item(item_id="555", upc=UPCA, price="17.99"), sold_by_walmart=False))
    item = client.post("/watchlist", json={"kroger_product_id": KROGER_ID}).json()

    stores = client.get(f"/products/{item['product_id']}/stores").json()
    links = {l["store_id"]: l["url"] for l in client.get(f"/products/{item['product_id']}/links").json()}

    assert walmart_store_id not in {s["store_id"] for s in stores}        # no Walmart price...
    assert links[walmart_store_id] == "https://www.walmart.com/ip/555"   # ...but still a link


def test_links_404_for_unknown_product(client):
    assert client.get("/products/999999/links").status_code == 404
