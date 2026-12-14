from decimal import Decimal

# ==========================================
# GET /watchlist Tests
# ==========================================

def test_watchlist_is_empty(client,fake_kroger,store_ids):
    # no items in watchlist
    response = client.get("/watchlist")

    # assert watchlist is empty
    assert response.status_code == 200
    assert response.json() == []

def test_watchlist_has_items(client,fake_kroger,store_ids):
    fake_kroger.prices[store_ids[0]] = Decimal("4.99")
    
    # add item to watchlist
    post = client.post("/watchlist", json={"kroger_product_id": "0001"})
    assert post.status_code == 201
    added = post.json()
    
    # get watchlist
    response = client.get("/watchlist")
    assert response.status_code == 200
    items = response.json()
    assert len(items) == 1
    item = items[0]
    
    # look in conftest.py get_product() for product details
    assert item["name"] == "Test Cheddar"
    assert item["best_price"] == "4.99"
    assert item["product_id"] == added["product_id"]
    assert item["last_checked_at"] is not None
  

def test_users_only_see_their_own_watchlist(client, fake_kroger, store_ids, login_as):
    # Arrange: the dev user adds a product
    fake_kroger.prices[store_ids[0]] = Decimal("4.99")
    response = client.post("/watchlist", json={"kroger_product_id": "0001"})
    assert response.status_code == 201

    # Act: switch to Bob and look at his watchlist
    login_as("bob")
    response = client.get("/watchlist")

    # Assert: Bob doesn't see the dev user's product
    assert response.status_code == 200
    assert response.json() == []

# ==========================================
# POST /watchlist Tests
# ==========================================

def test_return_item_with_price(client,fake_kroger,store_ids,conn):
    # insert product into watchlist
    fake_kroger.prices[store_ids[0]] = Decimal("4.99")
    response = client.post("/watchlist", json={"kroger_product_id": "0001"})
    assert response.status_code == 201
    item = response.json()

    # get the city from the product we put in our watchlist
    city = conn.execute(
        "SELECT city FROM stores WHERE external_location_id = %s", (store_ids[0],)
        ).fetchone()["city"]

    # assert new watchlist item has a best_price, best_store and last_checked_at
    assert item["best_price"] == "4.99"
    assert item["best_store"] == city
    assert item["last_checked_at"] is not None

def test_cheapest_store_returns_best_price(client,fake_kroger,store_ids,conn):
    # set different prices for a product at different stores
    fake_kroger.prices[store_ids[0]] = Decimal("4.99")
    fake_kroger.prices[store_ids[1]] = Decimal("3.99")
    fake_kroger.prices[store_ids[2]] = Decimal("5.99")

    # insert product with cheapest price into watchlist
    response = client.post("/watchlist", json={"kroger_product_id": "0001"})
    assert response.status_code == 201
    item = response.json()

    # get store 1 city since that one has the cheapest price
    city = conn.execute(
        "SELECT city FROM stores WHERE external_location_id = %s", (store_ids[1],)
        ).fetchone()["city"]

    # assert new watchlist item has a best_price, best_store and last_checked_at
    assert item["best_price"] == "3.99"
    assert item["best_store"] == city
    assert item["last_checked_at"] is not None

def test_product_no_store_carries_returns_404(client):
    #leave fake_kroger.prices empty
    response = client.post("/watchlist", json={"kroger_product_id": "0001"})
    assert response.status_code == 404

def test_adding_item_twice_to_watchlist_no_duplicates(client,fake_kroger,store_ids):
    # insert product (0001) at store 0 into watchlist
    fake_kroger.prices[store_ids[0]] = Decimal("4.99")
    response = client.post("/watchlist", json={"kroger_product_id": "0001"})
    assert response.status_code == 201
    item = response.json()
    first_id = item["product_id"]

    # try to insert the same product again
    response = client.post("/watchlist", json={"kroger_product_id": "0001"})
    assert response.status_code == 201

    # insert different product (0002) at store 0 into watchlist
    response = client.post("/watchlist", json={"kroger_product_id": "0002"})
    assert response.status_code == 201
    item = response.json()
    second_id = item["product_id"]

    # make sure that watchlist length doesn't have duplicates and is correct product ids
    response = client.get("/watchlist")
    assert response.status_code == 200
    watchlist = response.json()
    assert len(watchlist) == 2
    assert {item["product_id"] for item in watchlist} == {first_id, second_id}

def test_readd_tracked_item_no_extra_calls(client,fake_kroger,store_ids):
    # insert product into watchlist at every store, 1 call to lookup product, 3 more calls to get prices of other stores
    fake_kroger.prices[store_ids[0]] = Decimal("4.99")
    fake_kroger.prices[store_ids[1]] = Decimal("3.00")
    fake_kroger.prices[store_ids[2]] = Decimal("4.00")
    fake_kroger.prices[store_ids[3]] = Decimal("5.99")
    for extra_store in store_ids[4:]:                       # any stores added later
        fake_kroger.prices[extra_store] = Decimal("6.99")
    response = client.post("/watchlist", json={"kroger_product_id": "0001"})
    assert response.status_code == 201

    # assert that made one API call per store
    assert len(fake_kroger.calls) == len(store_ids)

    # clear the calls 
    fake_kroger.calls.clear()

    # re-add item, this will be 1 call to lookup the product (starts at store 0), we don't have to fetch prices again
    response = client.post("/watchlist", json={"kroger_product_id": "0001"})
    assert response.status_code == 201
    assert fake_kroger.calls == [("0001",store_ids[0])]

def test_krogererror_at_one_store_still_adds_item(client,fake_kroger,store_ids,conn):
    # insert prices into all the stores
    fake_kroger.prices[store_ids[0]] = Decimal("4.99")
    fake_kroger.prices[store_ids[1]] = Decimal("3.00")
    fake_kroger.prices[store_ids[2]] = Decimal("4.00")
    fake_kroger.prices[store_ids[3]] = Decimal("5.99")
    for extra_store in store_ids[4:]:                       # any stores added later
        fake_kroger.prices[extra_store] = Decimal("6.99")

    # put one store in fail_at
    fake_kroger.fail_at.add(store_ids[1])

    # insert item into watchlist, we will still get a price from other stores
    response = client.post("/watchlist", json={"kroger_product_id": "0001"})
    assert response.status_code == 201

    # check that there is one row in ingestion_runs that show 1 failure
    runs = conn.execute(
        """
        SELECT status, listings_checked, failures FROM ingestion_runs
        """
    ).fetchall()
    assert len(runs)==1
    run = runs[0]
    assert run["failures"] == 1
    assert run["listings_checked"] == len(store_ids) - 1    # every store but the failed one
    assert run["status"] == "succeeded"

    # check that the best price is $4 since store 1 run failed
    assert response.json()["best_price"] == "4.00"


def test_krogererror_at_first_store_still_adds_item(client,fake_kroger,store_ids,conn):
    # insert prices into all the stores
    fake_kroger.prices[store_ids[0]] = Decimal("2.99")
    fake_kroger.prices[store_ids[1]] = Decimal("3.00")
    fake_kroger.prices[store_ids[2]] = Decimal("4.00")
    fake_kroger.prices[store_ids[3]] = Decimal("5.99")
    for extra_store in store_ids[4:]:                       # any stores added later
        fake_kroger.prices[extra_store] = Decimal("6.99")

    # put one store in fail_at
    fake_kroger.fail_at.add(store_ids[0])

    # insert item into watchlist, we will still get a price from other stores
    response = client.post("/watchlist", json={"kroger_product_id": "0001"})
    assert response.status_code == 201

    # check that there is one row in ingestion_runs that show 1 failure
    runs = conn.execute(
        """
        SELECT status, listings_checked, failures FROM ingestion_runs
        """
    ).fetchall()
    assert len(runs)==1
    run = runs[0]
    assert run["failures"] == 1
    assert run["listings_checked"] == len(store_ids) - 1    # every store but the failed one
    assert run["status"] == "succeeded"

    # check that the best price is $3 since store 0 run failed
    assert response.json()["best_price"] == "3.00"


def test_krogererror_all_stores_unresponsive(client,fake_kroger,store_ids,conn):
    # every store carries the product, so only the failures can stop it
    fake_kroger.prices[store_ids[0]] = Decimal("2.99")
    fake_kroger.prices[store_ids[1]] = Decimal("3.00")
    fake_kroger.prices[store_ids[2]] = Decimal("4.00")
    fake_kroger.prices[store_ids[3]] = Decimal("5.99")

    # every store fails
    fake_kroger.fail_at.add(store_ids[0])
    fake_kroger.fail_at.add(store_ids[1])
    fake_kroger.fail_at.add(store_ids[2])
    fake_kroger.fail_at.add(store_ids[3])

    # no store answered, so we can't tell if the product exists: 503, not 404
    response = client.post("/watchlist", json={"kroger_product_id": "0001"})
    assert response.status_code == 503

def test_krogererror_first_store_unresponsive_other_stores_no_product(client,fake_kroger,store_ids,conn):
    # only the first store carries the product; the others return None
    fake_kroger.prices[store_ids[0]] = Decimal("2.99")

    # ...and the first store fails
    fake_kroger.fail_at.add(store_ids[0])


    # the other stores said "not carried", but the failed store might have it: 503, not 404
    response = client.post("/watchlist", json={"kroger_product_id": "0001"})
    assert response.status_code == 503

# ==========================================
# DELETE /watchlist Tests
# ==========================================

def test_delete_hides_item(client, fake_kroger,store_ids):
    # insert product into watchlist, grab product_id
    fake_kroger.prices[store_ids[0]] = Decimal("4.99")
    response = client.post("/watchlist", json={"kroger_product_id": "0001"})
    assert response.status_code == 201
    product_id = response.json()["product_id"]

    # delete watchlist item identified by product_id
    response = client.delete(f"/watchlist/{product_id}")
    assert response.status_code == 204

    # make sure watchlist is now empty
    response = client.get("/watchlist")
    assert response.status_code == 200
    watchlist = response.json()
    assert watchlist == []

def test_removing_item_from_watchlist_twice_returns_404(client,fake_kroger,store_ids):
    # insert product into watchlist, grab product_id
    fake_kroger.prices[store_ids[0]] = Decimal("4.99")
    response = client.post("/watchlist", json={"kroger_product_id": "0001"})
    assert response.status_code == 201
    product_id = response.json()["product_id"]

    # delete watchlist item identified by product_id
    response = client.delete(f"/watchlist/{product_id}")
    assert response.status_code == 204

    # try to delete the same item again, get error
    response = client.delete(f"/watchlist/{product_id}")
    assert response.status_code == 404

def test_removing_product_not_on_watchlist_returns_404(client):
    # try to delete the product not on watchlist, get error
    response = client.delete("/watchlist/99999")
    assert response.status_code == 404

def test_readding_after_removing_reactivates_same_row(client,fake_kroger,store_ids,conn):
    # insert product into watchlist, grab product_id
    fake_kroger.prices[store_ids[0]] = Decimal("4.99")
    response = client.post("/watchlist", json={"kroger_product_id": "0001"})
    assert response.status_code == 201
    product_id = response.json()["product_id"]

    # delete watchlist item identified by product_id
    response = client.delete(f"/watchlist/{product_id}")
    assert response.status_code == 204

    # re-add product
    response = client.post("/watchlist", json={"kroger_product_id": "0001"})
    assert response.status_code == 201

    # check that watchlist_items still only has 1 row and active == True
    rows = conn.execute(
        """
        SELECT active
        FROM watchlist_items
        """
    ).fetchall()
    assert len(rows)==1
    assert rows[0]["active"] == True

def test_users_only_remove_their_own_items(client,fake_kroger,store_ids,login_as,conn):
    # login as Bob, add a product to watchlist
    bob = login_as("bob")
    fake_kroger.prices[store_ids[0]] = Decimal("4.99")
    response = client.post("/watchlist", json={"kroger_product_id": "0001"})
    assert response.status_code == 201
    product_id = response.json()["product_id"]
    
    # switch to Alice
    login_as("alice")
    response = client.get("/watchlist")
    
    # Make sure Alice can't see Bob's watchlist
    assert response.status_code == 200
    assert response.json() == []

    # Alice tries to delete item from Bob's watchlist
    response = client.delete(f"/watchlist/{product_id}")
    assert response.status_code == 404

    # Use conn with Bob's id to check and make sure Bob's watchlist is still intact
    row = conn.execute(
    "SELECT active FROM watchlist_items WHERE user_id = %s AND product_id = %s",
    (bob["id"], product_id),
    ).fetchone()
    assert row["active"] is True

    
    


# ==========================================
# POST /alerts/{id}/enabled Tests
# ==========================================

def _item_with_alert(client, fake_kroger, store_ids, target="3.50"):
    fake_kroger.prices[store_ids[0]] = Decimal("4.99")
    product_id = client.post("/watchlist", json={"kroger_product_id": "0001"}).json()["product_id"]
    alert = client.post(f"/watchlist/{product_id}/alerts", json={"target_price": target}).json()
    return product_id, alert


def test_turning_alert_off_keeps_its_target(client, fake_kroger, store_ids):
    product_id, alert = _item_with_alert(client, fake_kroger, store_ids)

    response = client.post(f"/alerts/{alert['id']}/enabled", json={"enabled": False})

    assert response.status_code == 200
    body = response.json()
    assert body["enabled"] is False
    assert body["target_price"] == "3.50"
    assert body["product_id"] == product_id
    listed = client.get("/alerts").json()
    assert [a["enabled"] for a in listed] == [False]


def test_turning_alert_back_on(client, fake_kroger, store_ids):
    _, alert = _item_with_alert(client, fake_kroger, store_ids)
    client.post(f"/alerts/{alert['id']}/enabled", json={"enabled": False})

    response = client.post(f"/alerts/{alert['id']}/enabled", json={"enabled": True})

    assert response.status_code == 200
    assert response.json()["enabled"] is True


def test_cannot_toggle_someone_elses_alert(client, fake_kroger, store_ids, login_as):
    _, alert = _item_with_alert(client, fake_kroger, store_ids)

    login_as("bob")
    response = client.post(f"/alerts/{alert['id']}/enabled", json={"enabled": False})

    assert response.status_code == 404

# ==========================================
# GET /watchlist/stats and /watchlist/stores (batch)
# ==========================================

def _track_two(client, fake_kroger, store_ids):
    """Track two products, both sold at two stores. Returns their product ids."""
    fake_kroger.prices[store_ids[0]] = Decimal("4.99")
    fake_kroger.prices[store_ids[1]] = Decimal("3.99")
    ids = []
    for kroger_id in ("0001", "0002"):      # different ids -> different UPCs -> 2 products
        response = client.post("/watchlist", json={"kroger_product_id": kroger_id})
        assert response.status_code == 201
        ids.append(response.json()["product_id"])
    return ids


def test_batch_stats_returns_every_watched_product(client, fake_kroger, store_ids):
    first, second = _track_two(client, fake_kroger, store_ids)

    response = client.get("/watchlist/stats")

    assert response.status_code == 200
    rows = response.json()
    assert len(rows) == 4                                   # 2 products x 2 stores
    assert {r["product_id"] for r in rows} == {first, second}
    assert all("recommendation" in r for r in rows)


def test_batch_stores_cheapest_first_for_each_product(client, fake_kroger, store_ids):
    first, second = _track_two(client, fake_kroger, store_ids)

    response = client.get("/watchlist/stores")

    assert response.status_code == 200
    rows = response.json()
    assert len(rows) == 4
    for product_id in (first, second):
        prices = [r["price"] for r in rows if r["product_id"] == product_id]
        assert prices == ["3.99", "4.99"]                   # ORDER BY product_id, price


def test_batch_routes_skip_removed_items(client, fake_kroger, store_ids):
    first, second = _track_two(client, fake_kroger, store_ids)
    assert client.delete(f"/watchlist/{first}").status_code == 204

    stats = client.get("/watchlist/stats").json()
    stores = client.get("/watchlist/stores").json()

    assert {r["product_id"] for r in stats} == {second}
    assert {r["product_id"] for r in stores} == {second}


def test_batch_routes_only_show_your_own_products(client, fake_kroger, store_ids, login_as):
    _track_two(client, fake_kroger, store_ids)              # the dev user tracks 2 products

    login_as("bob")                                         # Bob hasn't tracked anything

    assert client.get("/watchlist/stats").json() == []
    assert client.get("/watchlist/stores").json() == []


def test_batch_routes_with_empty_watchlist(client):
    # ANY('{}') matches nothing, so an empty list just returns no rows (no special case)
    assert client.get("/watchlist/stats").json() == []
    assert client.get("/watchlist/stores").json() == []