"""Record the current price of every listing. Run once a day.

Based on the products and listings already in the database (populated by track_products.py),
the script calls Kroger's API to get the current price of each listing, and inserts a row into
price_observations. It also updates the listing's last_checked_at timestamp, and records 
the run in ingestion_runs with the number of listings checked and the number of failures. 

The per-listing work lives in app/pricing.py, which POST /watchlist also uses to record
a first price for newly added products.
"""

import os
from pathlib import Path

import psycopg
from dotenv import load_dotenv

from app.kroger import KrogerClient
from app.pricing import finish_run, quote_from_kroger, record_price, start_run
from app.alerting import create_alert_events, send_pending_alerts

load_dotenv(Path(__file__).resolve().parents[2] / ".env")


def main():
    client = KrogerClient.from_env()

    with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
        # 1: start the run and commit, so it's recorded even if the script crashes
        run_id = start_run(conn)
        conn.commit()

        # 2: select (listing id, external_product_id, store's external_location_id)
        listings = conn.execute(
            """
            SELECT l.id, l.external_product_id, s.external_location_id
            FROM listings l
            JOIN stores s    ON l.store_id = s.id
            JOIN retailers r ON l.retailer_id = r.id
            WHERE r.name = 'Smith''s';
            """
        ).fetchall()

        checked = failures = 0
        for listing_id, external_product_id, location_id in listings:
            try:
                # this makes one api call per listing
                product = client.get_product(external_product_id, location_id)

                # 3 + 4: insert into price_observations and set last_checked_at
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

        # 5: finished_at, counts, and status ('succeeded' if checked > 0 else 'failed')
        finish_run(conn, run_id, checked, failures)
        conn.commit()
        print(f"Run {run_id}: {checked} prices saved, {failures} failures")

        # 6: alerts: find who to email, save those rows, then send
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
