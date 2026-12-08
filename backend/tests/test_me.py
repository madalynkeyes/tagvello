from decimal import Decimal

from app.alerting import create_alert_events

# ==========================================
# Helpers
# ==========================================

def _track(client, fake_kroger, store_ids, price="4.99"):
    """Add the fake product (sold at the first store) to the current user's watchlist."""
    fake_kroger.prices[store_ids[0]] = Decimal(price)
    response = client.post("/watchlist", json={"kroger_product_id": "0001"})
    assert response.status_code == 201
    return response.json()["product_id"]


def _latest_run(conn):
    return conn.execute("SELECT max(id) AS id FROM ingestion_runs").fetchone()["id"]


# ==========================================
# GET /me
# ==========================================

def test_new_user_profile_has_zero_counts(client):
    response = client.get("/me")

    assert response.status_code == 200
    me = response.json()
    assert me["emails_enabled"] is True
    assert (me["items_tracked"], me["alerts_on"], me["emails_sent"]) == (0, 0, 0)
    assert me["email"]
    assert me["created_at"]


def test_counts_follow_watchlist_and_alerts(client, fake_kroger, store_ids):
    product_id = _track(client, fake_kroger, store_ids)
    alert = client.post(f"/watchlist/{product_id}/alerts", json={"target_price": "3.50"}).json()

    me = client.get("/me").json()
    assert (me["items_tracked"], me["alerts_on"]) == (1, 1)

    # turning the alert's emails off no longer counts it as on
    client.post(f"/alerts/{alert['id']}/enabled", json={"enabled": False})
    assert client.get("/me").json()["alerts_on"] == 0

    # removed (soft-deleted) items don't count
    client.delete(f"/watchlist/{product_id}")
    assert client.get("/me").json()["items_tracked"] == 0


# ==========================================
# POST /me/settings
# ==========================================

def test_pause_and_resume_all_emails(client):
    response = client.post("/me/settings", json={"emails_enabled": False})

    assert response.status_code == 200
    assert response.json()["emails_enabled"] is False
    assert client.get("/me").json()["emails_enabled"] is False

    client.post("/me/settings", json={"emails_enabled": True})
    assert client.get("/me").json()["emails_enabled"] is True


# ==========================================
# GET /me/export
# ==========================================

def test_export_is_csv_with_one_row_per_price(client, fake_kroger, store_ids, conn):
    _track(client, fake_kroger, store_ids, price="4.99")
    observations = conn.execute("SELECT count(*) AS n FROM price_observations").fetchone()["n"]

    response = client.get("/me/export")

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/csv")
    lines = response.text.strip().splitlines()
    assert lines[0] == "product,size,store,price,observed_at"
    assert len(lines) - 1 == observations
    assert "Test Cheddar" in lines[1]
    assert "4.99" in lines[1]


def test_export_only_includes_your_own_watchlist(client, fake_kroger, store_ids, login_as):
    _track(client, fake_kroger, store_ids)

    login_as("bob")
    lines = client.get("/me/export").text.strip().splitlines()

    assert lines == ["product,size,store,price,observed_at"]


# ==========================================
# DELETE /me
# ==========================================

def test_delete_account_removes_your_data(client, fake_kroger, store_ids, conn):
    product_id = _track(client, fake_kroger, store_ids)
    client.post(f"/watchlist/{product_id}/alerts", json={"target_price": "3.50"})

    response = client.delete("/me")

    assert response.status_code == 204
    assert conn.execute("SELECT count(*) AS n FROM watchlist_items").fetchone()["n"] == 0
    assert conn.execute("SELECT count(*) AS n FROM alert_rules").fetchone()["n"] == 0
    # shared product and price data stays
    assert conn.execute("SELECT count(*) AS n FROM products").fetchone()["n"] == 1
    # the next request starts a fresh, empty account
    assert client.get("/watchlist").json() == []


def test_delete_account_leaves_other_users_alone(client, fake_kroger, store_ids, login_as, conn):
    _track(client, fake_kroger, store_ids)   # the dev user's item

    login_as("bob")
    assert client.delete("/me").status_code == 204

    assert conn.execute("SELECT count(*) AS n FROM watchlist_items").fetchone()["n"] == 1


# ==========================================
# Alert checker respects the pause switch
# ==========================================

def test_paused_user_gets_no_alert_events(client, fake_kroger, store_ids, conn):
    product_id = _track(client, fake_kroger, store_ids, price="3.00")
    client.post(f"/watchlist/{product_id}/alerts", json={"target_price": "3.50"})
    client.post("/me/settings", json={"emails_enabled": False})

    assert create_alert_events(conn, _latest_run(conn)) == []


def test_active_user_still_gets_alert_events(client, fake_kroger, store_ids, conn):
    product_id = _track(client, fake_kroger, store_ids, price="3.00")
    client.post(f"/watchlist/{product_id}/alerts", json={"target_price": "3.50"})

    assert len(create_alert_events(conn, _latest_run(conn))) == 1
