"""Recording prices. Shared by the daily ingest (worker/ingest.py) and POST /watchlist.

A price is recorded on a listing (one product at one store). Every price belongs to an
ingestion run, so each caller starts a run, records prices, and then finishes the run.

Each retailer's API answers in its own shape (KrogerProduct, WalmartItem). The
quote_from_* functions turn either one into a PriceQuote, and record_price only
ever sees a PriceQuote, so adding a retailer means adding one quote_from_* function.

These functions never commit; the caller decides when to commit. They also don't
index rows by name or position, so they work with tuple rows (the worker) and dict
rows (the API) alike.
"""

import logging
from dataclasses import dataclass
from decimal import Decimal

import psycopg
from psycopg.rows import tuple_row

from app.kroger import KrogerClient, KrogerProduct
from app.walmart import WalmartItem

log = logging.getLogger(__name__)


@dataclass(frozen=True)
class PriceQuote:
    """One price from one source, ready to save as a price_observations row."""

    regular_price: Decimal
    promo_price: Decimal | None     # None = no sale
    source: str                     # must match the CHECK on price_observations.source


def quote_from_kroger(product: KrogerProduct | None) -> PriceQuote | None:
    """None if the store doesn't sell it or has no price (often out of stock)."""
    if product is None or product.regular_price is None:
        return None
    return PriceQuote(product.regular_price, product.promo_price, "kroger_api")


def quote_from_walmart(item: WalmartItem | None) -> PriceQuote | None:
    """Walmart's salePrice is simply today's walmart.com price, not a sale, so it is
    the regular price and promo_price stays NULL. msrp is ignored on purpose: it's a
    list price, and using it would make everything look like a deal.

    Stock is ignored too. Walmart marks most groceries "Not available" because it won't
    ship them, even though it sells them in stores (offerType STORE_ONLY) at that price.
    Skipping those would throw away most Walmart grocery prices.

    Outside sellers are skipped: when a marketplace seller has the listing, salePrice is
    their (usually much higher, shipped) price, not Walmart's. No price beats a wrong one."""
    if item is None or item.sale_price is None or not item.sold_by_walmart:
        return None
    return PriceQuote(item.sale_price, None, "walmart_api")


def save_listing_url(conn: psycopg.Connection, listing_id: int, url: str | None) -> None:
    """Store (or correct) the link to the listing's product page. Only writes when it changed."""
    if url:
        conn.execute(
            "UPDATE listings SET url = %s WHERE id = %s AND url IS DISTINCT FROM %s",
            (url, listing_id, url),
        )


def kroger_page_url(website: str | None, product: KrogerProduct | None) -> str | None:
    """retailers.website + Kroger's product path, e.g. https://www.smithsfoodanddrug.com/p/..."""
    if not website or product is None or not product.page_path:
        return None
    return website.rstrip("/") + product.page_path


def start_run(conn: psycopg.Connection) -> int:
    """Insert an ingestion_runs row and return its id."""
    with conn.cursor(row_factory=tuple_row) as cur:
        return cur.execute("INSERT INTO ingestion_runs DEFAULT VALUES RETURNING id").fetchone()[0]


def record_price(
    conn: psycopg.Connection, run_id: int, listing_id: int, quote: PriceQuote | None
) -> bool:
    """Save one listing's current price and mark the listing as checked.

    Returns False (and saves nothing) if there is no price: not sold there, or out of stock.
    """
    if quote is None:
        return False
    conn.execute(
        """
        INSERT INTO price_observations (listing_id, ingestion_run_id, regular_price, promo_price, source)
        VALUES (%s, %s, %s, %s, %s)
        """,
        (listing_id, run_id, quote.regular_price, quote.promo_price, quote.source),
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
    walmart_item: WalmartItem | None = None,
) -> None:
    """Record a first price at every store for a product that has never been checked.

    `already_fetched` maps a Smith's store's Kroger location id to the API response we
    already have for it (None = not sold there), so those stores aren't called again.
    `walmart_item` is the Walmart lookup POST /watchlist already made, so the
    Walmart.com listing is priced without a second Walmart call.
    If the product's listings have all been checked before, this makes no API calls.

    Commits after each listing, like the daily ingest, so one failed store doesn't
    undo the others. Failures are logged, not raised: the nightly ingest fills them in.
    """
    with conn.cursor(row_factory=tuple_row) as cur:
        listings = cur.execute(
            """
            SELECT l.id, l.external_product_id, s.external_location_id, r.name
            FROM listings l
            JOIN stores s    ON l.store_id = s.id
            JOIN retailers r ON l.retailer_id = r.id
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
    for listing_id, external_product_id, location_id, retailer in listings:
        try:
            if retailer == "Walmart":
                # Only the item POST /watchlist looked up; anything else waits for the nightly ingest.
                item = walmart_item if walmart_item and walmart_item.item_id == external_product_id else None
                quote = quote_from_walmart(item)
            elif location_id in already_fetched:
                quote = quote_from_kroger(already_fetched[location_id])
            else:
                quote = quote_from_kroger(kroger.get_product(external_product_id, location_id))
            if record_price(conn, run_id, listing_id, quote):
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