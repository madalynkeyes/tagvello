"""Tests for GET /products/{id}/stats: is today's price a good deal?"""

# ==========================================
# Helpers
# ==========================================

def _make_listing(conn):
    """One product sold at the first seed store. Returns (product_id, listing_id)."""
    product_id = conn.execute(
        "INSERT INTO products (name) VALUES ('Test Crackers') RETURNING id"
    ).fetchone()["id"]
    listing_id = conn.execute(
        """
        INSERT INTO listings (product_id, retailer_id, store_id, external_product_id)
        SELECT %s, s.retailer_id, s.id, 'test-0001'
        FROM stores s ORDER BY s.id LIMIT 1
        RETURNING id
        """,
        (product_id,),
    ).fetchone()["id"]
    return product_id, listing_id


def _observe(conn, listing_id, days_ago, regular, promo=None):
    """Record one price, `days_ago` days in the past.

    price_observations is UNIQUE on (listing_id, ingestion_run_id),
    so every observation gets its own ingestion run.
    """
    run_id = conn.execute(
        "INSERT INTO ingestion_runs (status) VALUES ('succeeded') RETURNING id"
    ).fetchone()["id"]
    conn.execute(
        """
        INSERT INTO price_observations
            (listing_id, ingestion_run_id, regular_price, promo_price, observed_at)
        VALUES (%s, %s, %s, %s, now() - make_interval(days => %s))
        """,
        (listing_id, run_id, regular, promo, days_ago),
    )


# ==========================================
# Recommendations
# ==========================================

def test_sale_at_the_usual_price_is_a_fake_sale(client, conn):
    product_id, listing_id = _make_listing(conn)
    # 12 days of history. It once hit $4.29, so today's sale isn't the lowest
    # (otherwise the 'buy' rule would win first).
    _observe(conn, listing_id, days_ago=12, regular="4.29")
    _observe(conn, listing_id, days_ago=9,  regular="4.59")
    _observe(conn, listing_id, days_ago=6,  regular="4.59")
    _observe(conn, listing_id, days_ago=3,  regular="4.49")
    # Today: "on sale" from $4.99 to $4.49, which is exactly the average
    _observe(conn, listing_id, days_ago=0,  regular="4.99", promo="4.49")

    response = client.get(f"/products/{product_id}/stats")

    assert response.status_code == 200
    [row] = response.json()                 # one store -> one row
    assert row["on_sale"] is True
    assert row["is_lowest_30d"] is False
    assert row["n_obs"] == 5
    assert float(row["pct_vs_avg"]) == 0.0  # (4.29+4.59+4.59+4.49+4.49) / 5 = 4.49
    assert row["recommendation"] == "fake_sale"


def test_not_enough_price_checks(client, conn):
    product_id, listing_id = _make_listing(conn)
    # Fewer than 3 price checks
    _observe(conn, listing_id, days_ago=12, regular="5.00")

    # Today: "on sale" from $4.99 to $4.49
    _observe(conn, listing_id, days_ago=0,  regular="4.99", promo="4.49")

    response = client.get(f"/products/{product_id}/stats")

    assert response.status_code == 200
    [row] = response.json()                 # one store -> one row
    assert row["on_sale"] is True
    assert row["is_lowest_30d"] is True
    assert row["n_obs"] == 2
    assert float(row["pct_vs_avg"]) == -5.4  # average is (5.00+4.49)/2 = 4.745; (4.49-4.745)/4.745 = -5.4%
    assert row["recommendation"] == "not_enough_data"


def test_not_enough_days(client, conn):
    product_id, listing_id = _make_listing(conn)
    # Tracked under 7 days
    _observe(conn, listing_id, days_ago=4, regular="4.29")
    _observe(conn, listing_id, days_ago=3,  regular="4.59")
    _observe(conn, listing_id, days_ago=2,  regular="4.59")
    _observe(conn, listing_id, days_ago=1,  regular="4.49")

    # Today: "on sale" from $4.99 to $4.49
    _observe(conn, listing_id, days_ago=0,  regular="4.99", promo="4.49")

    response = client.get(f"/products/{product_id}/stats")

    assert response.status_code == 200
    [row] = response.json()                 # one store -> one row
    assert row["on_sale"] is True
    assert row["is_lowest_30d"] is False
    assert row["n_obs"] == 5
    assert float(row["pct_vs_avg"]) == 0.0  # (4.29+4.59+4.59+4.49+4.49) / 5 = 4.49
    assert row["recommendation"] == "not_enough_data"


def test_lowest_price_is_a_buy_even_on_sale(client, conn):
    product_id, listing_id = _make_listing(conn)
    _observe(conn, listing_id, days_ago=12, regular="4.99")
    _observe(conn, listing_id, days_ago=9,  regular="4.79")
    _observe(conn, listing_id, days_ago=6,  regular="4.99")
    _observe(conn, listing_id, days_ago=3,  regular="4.89")
    # Today: a real sale, $4.29 is the lowest price recorded
    _observe(conn, listing_id, days_ago=0,  regular="4.99", promo="4.29")

    response = client.get(f"/products/{product_id}/stats")

    assert response.status_code == 200
    [row] = response.json()
    assert row["on_sale"] is True
    assert row["is_lowest_30d"] is True
    assert row["low_30d"] == "4.29"
    # 'buy' comes before 'fake_sale' in the CASE, so a sale that's
    # also the lowest price is a real deal
    assert row["recommendation"] == "buy"


def test_well_below_average_is_a_buy(client, conn):
    product_id, listing_id = _make_listing(conn)
    # It hit $3.99 once, so today isn't the lowest. This tests the -5% rule alone.
    _observe(conn, listing_id, days_ago=12, regular="3.99")
    _observe(conn, listing_id, days_ago=9,  regular="5.29")
    _observe(conn, listing_id, days_ago=6,  regular="5.29")
    _observe(conn, listing_id, days_ago=3,  regular="5.29")
    _observe(conn, listing_id, days_ago=0,  regular="4.49")   # not on sale, just cheaper

    response = client.get(f"/products/{product_id}/stats")

    assert response.status_code == 200
    [row] = response.json()
    assert row["on_sale"] is False
    assert row["is_lowest_30d"] is False
    assert row["avg_30d"] == "4.87"                # (3.99+5.29*3+4.49) / 5
    assert float(row["pct_vs_avg"]) == -7.8         # (4.49-4.87)/4.87
    assert row["recommendation"] == "buy"


def test_above_average_is_a_wait(client, conn):
    product_id, listing_id = _make_listing(conn)
    _observe(conn, listing_id, days_ago=12, regular="3.99")
    _observe(conn, listing_id, days_ago=9,  regular="3.99")
    _observe(conn, listing_id, days_ago=6,  regular="4.09")
    _observe(conn, listing_id, days_ago=3,  regular="3.99")
    _observe(conn, listing_id, days_ago=0,  regular="4.49")   # price went up

    response = client.get(f"/products/{product_id}/stats")

    assert response.status_code == 200
    [row] = response.json()
    assert row["on_sale"] is False
    assert row["avg_30d"] == "4.11"                # (3.99*3+4.09+4.49) / 5
    assert float(row["pct_vs_avg"]) == 9.2          # (4.49-4.11)/4.11
    assert row["recommendation"] == "wait"


def test_usual_price_is_fair(client, conn):
    product_id, listing_id = _make_listing(conn)
    # Small ups and downs. It once hit $4.39, so today's $4.49 isn't the lowest
    # (a price tied for lowest would count as 'buy').
    _observe(conn, listing_id, days_ago=12, regular="4.39")
    _observe(conn, listing_id, days_ago=9,  regular="4.59")
    _observe(conn, listing_id, days_ago=6,  regular="4.49")
    _observe(conn, listing_id, days_ago=3,  regular="4.59")
    _observe(conn, listing_id, days_ago=0,  regular="4.49")

    response = client.get(f"/products/{product_id}/stats")

    assert response.status_code == 200
    [row] = response.json()
    assert row["on_sale"] is False
    assert row["is_lowest_30d"] is False
    assert float(row["pct_vs_avg"]) == -0.4         # average is 4.51
    assert row["recommendation"] == "fair"


def test_small_real_sale_is_fair_not_fake(client, conn):
    product_id, listing_id = _make_listing(conn)
    # On sale and 3% below average: too small for 'buy',
    # but more than the 2% a fake sale allows
    _observe(conn, listing_id, days_ago=12, regular="4.39")
    _observe(conn, listing_id, days_ago=9,  regular="4.79")
    _observe(conn, listing_id, days_ago=6,  regular="4.79")
    _observe(conn, listing_id, days_ago=3,  regular="4.69")
    _observe(conn, listing_id, days_ago=0,  regular="4.79", promo="4.49")

    response = client.get(f"/products/{product_id}/stats")

    assert response.status_code == 200
    [row] = response.json()
    assert row["on_sale"] is True
    assert row["is_lowest_30d"] is False
    assert float(row["pct_vs_avg"]) == -3.0         # average is 4.63
    assert row["recommendation"] == "fair"
