"""
One-time: add Walmart.com listings (and a first price) for products Tagvello already tracks.

New products get their Walmart listing when they're added to a watchlist; this catches up
the ones added before Walmart was connected. Safe to run more than once: products that
already have a Walmart listing are skipped, and add_walmart_listing is an upsert.

Run from backend\\ with the venv active, after migrations/003_walmart.sql:
    python scripts/backfill_walmart.py              # your local database
    python scripts/backfill_walmart.py --dry-run    # only print what Walmart sells

For RDS, point DATABASE_URL at it for just this run (PowerShell):
    $env:DATABASE_URL = "postgresql://tagvello:PASSWORD@HOST:5432/tagvello?sslmode=require"
    python scripts/backfill_walmart.py
    Remove-Item Env:DATABASE_URL
"""

import os
import sys
import time
from pathlib import Path

import psycopg
from dotenv import load_dotenv
from psycopg.rows import dict_row

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
load_dotenv(Path(__file__).resolve().parents[2] / ".env")   # doesn't override a DATABASE_URL you set

from app.catalog import add_walmart_listing  # noqa: E402
from app.pricing import finish_run, quote_from_walmart, record_price, start_run  # noqa: E402
from app.walmart import WalmartClient, WalmartError  # noqa: E402

PAUSE_SECONDS = 1.0     # between lookups; Walmart answers 429 Too Many Requests if we go faster


def main() -> None:
    dry_run = "--dry-run" in sys.argv
    walmart = WalmartClient.from_env()

    with psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row) as conn:
        products = conn.execute(
            """
            SELECT p.id, p.name, p.gtin
            FROM products p
            WHERE p.gtin IS NOT NULL
              AND NOT EXISTS (
                  SELECT 1 FROM listings l
                  JOIN retailers r ON l.retailer_id = r.id
                  WHERE l.product_id = p.id AND r.name = 'Walmart'
              )
            ORDER BY p.id
            """
        ).fetchall()
        print(f"{len(products)} products without a Walmart.com listing\n")

        run_id = None
        found = priced = errors = 0
        for i, p in enumerate(products):
            if i:
                time.sleep(PAUSE_SECONDS)
            try:
                item = walmart.get_by_upc(p["gtin"])
            except WalmartError as e:
                errors += 1
                print(f"  ERROR  {p['name'][:50]}: {e}")
                continue
            if item is None:
                print(f"  -      {p['name'][:50]} (not on walmart.com)")
                continue
            found += 1
            print(f"  FOUND  {p['name'][:50]} -> {item.name[:40]} ${item.sale_price}")
            if dry_run:
                continue

            if run_id is None:              # one ingestion run for all the first prices
                run_id = start_run(conn)
                conn.commit()
            listing_id = add_walmart_listing(conn, p["id"], item)
            if record_price(conn, run_id, listing_id, quote_from_walmart(item)):
                priced += 1
            conn.commit()                   # per product, so one failure doesn't undo the rest

        if run_id is not None:
            finish_run(conn, run_id, priced, found - priced)
            conn.commit()

    action = "would add" if dry_run else "added"
    print(f"\nWalmart sells {found} of {len(products)}; {action} {found} listings"
          + ("" if dry_run else f", {priced} with a first price") + f"; {errors} errors.")


if __name__ == "__main__":
    main()
