"""Recording prices. Shared by the daily ingest (worker/ingest.py) and POST /watchlist.

A price is recorded on a listing (one product at one store). Every price belongs to an
ingestion run, so each caller starts a run, records prices, and then finishes the run.

These functions never commit; the caller decides when to commit. They also don't
index rows by name or position, so they work with tuple rows (the worker) and dict
rows (the API) alike.
"""

import logging

import psycopg
from psycopg.rows import tuple_row

from app.kroger import KrogerClient, KrogerProduct

log = logging.getLogger(__name__)


def start_run(conn: psycopg.Connection) -> int:
    """Insert an ingestion_runs row and return its id."""
    with conn.cursor(row_factory=tuple_row) as cur:
        return cur.execute("INSERT INTO ingestion_runs DEFAULT VALUES RETURNING id").fetchone()[0]


def record_price(
    conn: psycopg.Connection, run_id: int, listing_id: int, product: KrogerProduct | None
) -> bool:
    """Save one listing's current price and mark the listing as checked.

    Returns False (and saves nothing) if the store has no price for it:
    not sold there, or out of stock.
    """
    if product is None or product.regular_price is None:
        return False
    conn.execute(
        """
        INSERT INTO price_observations (listing_id, ingestion_run_id, regular_price, promo_price)
        VALUES (%s, %s, %s, %s)
        """,
        (listing_id, run_id, product.regular_price, product.promo_price),
    )
    conn.execute("UPDATE listings SET last_checked_at = NOW() WHERE id = %s", (listing_id,))
    return True


def finish_run(conn: psycopg.Connection, run_id: int, checked: int, failures: int) -> None:
    """Close the run with its counts. It succeeded if at least one price was saved."""
    conn.execute(
        """
        UPDATE ingestion_runs
        SET finished_at = NOW(), listings_checked = %s, failures = %s,
            status = CASE WHEN %s > 0 THEN 'succeeded' ELSE 'failed' END
        WHERE id = %s
        """,
        (checked, failures, checked, run_id),
    )


def record_first_prices(
    conn: psycopg.Connection,
    kroger: KrogerClient,
    product_id: int,
    already_fetched: dict[str, KrogerProduct | None],
) -> None:
    """Record a first price at every store for a product that has never been checked.

    `already_fetched` maps a store's Kroger location id to the API response we already
    have for it (None = not sold there), so those stores aren't called again.
    If the product's listings have all been checked before, this makes no API calls.

    Commits after each listing, like the daily ingest, so one failed store doesn't
    undo the others. Failures are logged, not raised: the nightly ingest fills them in.
    """
    with conn.cursor(row_factory=tuple_row) as cur:
        listings = cur.execute(
            """
            SELECT l.id, l.external_product_id, s.external_location_id
            FROM listings l
            JOIN stores s ON l.store_id = s.id
            WHERE l.product_id = %s AND l.last_checked_at IS NULL
            ORDER BY l.id
            """,
            (product_id,),
        ).fetchall()
    if not listings:
        return

    run_id = start_run(conn)
    conn.commit()

    checked = failures = 0
    for listing_id, external_product_id, location_id in listings:
        try:
            if location_id in already_fetched:
                product = already_fetched[location_id]
            else:
                product = kroger.get_product(external_product_id, location_id)
            if record_price(conn, run_id, listing_id, product):
                conn.commit()
                checked += 1
            else:
                failures += 1
        except Exception:
            conn.rollback()
            failures += 1
            log.exception("First price for listing %s at store %s failed", listing_id, location_id)

    finish_run(conn, run_id, checked, failures)
    conn.commit()
