"""Record the current price of every listing. Run once a day.

Based on the products and listings already in the database (populated by track_products.py,
POST /watchlist and scripts/backfill_walmart.py), the script asks each retailer's API for the
current price of each listing, and inserts a row into price_observations. It also updates the
listing's last_checked_at timestamp, and records the run in ingestion_runs with the number of
listings checked and the number of failures.

  - Smith's (Kroger API): one call per listing, because prices differ by store.
  - Walmart.com (Walmart I/O API): one call per 20 listings, because there is one online price.

The per-listing work lives in app/pricing.py, which POST /watchlist also uses to record
a first price for newly added products.
"""

import os
from pathlib import Path

import psycopg
from dotenv import load_dotenv

from app.kroger import KrogerClient
from app.pricing import (
    finish_run, kroger_page_url, quote_from_kroger, quote_from_walmart, record_price, save_listing_url, start_run,
)
from app.alerting import create_alert_events, send_pending_alerts
from app.walmart import WalmartClient, WalmartError, product_page

load_dotenv(Path(__file__).resolve().parents[2] / ".env")

WALMART_BATCH = 20      # the Walmart items endpoint takes up to 20 ids per call


def ingest_smiths(conn: psycopg.Connection, client: KrogerClient, run_id: int) -> tuple[int, int]:
    """Price every Smith's listing. Returns (checked, failures)."""
    # select (listing id, external_product_id, store's external_location_id)
    listings = conn.execute(
        """
        SELECT l.id, l.external_product_id, s.external_location_id, r.website
        FROM listings l
        JOIN stores s    ON l.store_id = s.id
        JOIN retailers r ON l.retailer_id = r.id
        WHERE r.name = 'Smith''s'
        ORDER BY l.id
        """
    ).fetchall()

    checked = failures = 0
    for listing_id, external_product_id, location_id, website in listings:
        try:
            # this makes one api call per listing
            product = client.get_product(external_product_id, location_id)
            save_listing_url(conn, listing_id, kroger_page_url(website, product))   # fills in or fixes the link

            # insert into price_observations and set last_checked_at
            if record_price(conn, run_id, listing_id, quote_from_kroger(product)):
                conn.commit()
                checked += 1
            else:
                failures += 1          # not sold here or out of stock
                print(f"Listing {listing_id}: no price at store {location_id}")
        except Exception as e:
            conn.rollback()
            failures += 1
            print(f"Listing {listing_id} failed: {e}")
    return checked, failures


def ingest_walmart(conn: psycopg.Connection, client: WalmartClient, run_id: int) -> tuple[int, int]:
    """Price every Walmart.com listing, 20 items per API call. Returns (checked, failures)."""
    listings = conn.execute(
        """
        SELECT l.id, l.external_product_id
        FROM listings l
        JOIN retailers r ON l.retailer_id = r.id
        WHERE r.name = 'Walmart'
        ORDER BY l.id
        """
    ).fetchall()

    checked = failures = 0
    for start in range(0, len(listings), WALMART_BATCH):
        batch = listings[start : start + WALMART_BATCH]
        try:
            items = client.get_items([item_id for _, item_id in batch])
        except WalmartError as e:
            failures += len(batch)     # the whole batch is one call, so it fails together
            print(f"Walmart batch of {len(batch)} failed: {e}")
            continue
        by_id = {item.item_id: item for item in items}

        for listing_id, item_id in batch:
            try:
                save_listing_url(conn, listing_id, product_page(item_id))   # fixes old affiliate links
                # None = Walmart didn't return it, or it's out of stock
                if record_price(conn, run_id, listing_id, quote_from_walmart(by_id.get(item_id))):
                    conn.commit()
                    checked += 1
                else:
                    failures += 1
                    item = by_id.get(item_id)
                    why = "sold by an outside seller" if item and not item.sold_by_walmart else "no price returned"
                    print(f"Listing {listing_id}: no Walmart.com price for item {item_id} ({why})")
            except Exception as e:
                conn.rollback()
                failures += 1
                print(f"Listing {listing_id} failed: {e}")
    return checked, failures


def walmart_client_or_none() -> WalmartClient | None:
    """Walmart isn't required: if its settings are missing, Smith's prices still run."""
    try:
        return WalmartClient.from_env()
    except (WalmartError, OSError) as e:
        print(f"Skipping Walmart.com: {e}")
        return None


def main():
    kroger = KrogerClient.from_env()
    walmart = walmart_client_or_none()

    with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
        # 1: start the run and commit, so it's recorded even if the script crashes
        run_id = start_run(conn)
        conn.commit()

        # 2: prices from each retailer
        checked, failures = ingest_smiths(conn, kroger, run_id)
        print(f"Smith's: {checked} prices saved, {failures} failures")
        if walmart is not None:
            w_checked, w_failures = ingest_walmart(conn, walmart, run_id)
            print(f"Walmart.com: {w_checked} prices saved, {w_failures} failures")
            checked += w_checked
            failures += w_failures

        # 3: finished_at, counts, and status ('succeeded' if checked > 0 else 'failed')
        finish_run(conn, run_id, checked, failures)
        conn.commit()
        print(f"Run {run_id}: {checked} prices saved, {failures} failures")

        # 4: alerts: find who to email, save those rows, then send
        new_alerts = create_alert_events(conn, run_id)
        conn.commit()
        sent, failed = send_pending_alerts(conn)
        print(f"Alerts: {len(new_alerts)} new, {sent} sent, {failed} failed")


def lambda_handler(event, context):
    """AWS entry point (template.yaml: Handler worker.ingest.lambda_handler).
    EventBridge Scheduler calls this every morning. Output goes to CloudWatch Logs."""
    main()
    return {"status": "done"}


if __name__ == "__main__":
    main()
