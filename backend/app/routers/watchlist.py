"""The signed-in user's watchlist."""
import logging
import psycopg
from fastapi import APIRouter, Depends, HTTPException, Response

from app.auth import get_current_user
from app.db import get_conn
from app.deps import get_kroger, get_walmart
from app.kroger import KrogerClient, KrogerError
from app.schemas import DealStats, StorePrice, WatchlistAdd, WatchlistItem
from app.catalog import track_product, add_walmart_listing
from app.pricing import record_first_prices
from app.routers.products import fetch_deal_stats, fetch_store_prices
from app.walmart import WalmartClient, WalmartError                # NEW

log = logging.getLogger(__name__)                                  # NEW

router = APIRouter(prefix="/watchlist", tags=["watchlist"])

def fetch_watchlist(
    conn: psycopg.Connection, 
    user_id,
    product_id: int | None = None
) -> list[dict]:
    """Everything the user is watching, with the cheapest latest price across stores,
        pass in a product_id to get just that one item"""
    return conn.execute(
        """
        WITH watchlist AS (
            SELECT product_id
            FROM watchlist_items
            WHERE user_id = %(user_id)s 
            AND active = true
            AND (%(product_id)s::bigint IS NULL OR product_id = %(product_id)s)
        ),
        latest AS (
            SELECT DISTINCT ON (listing_id)
                listing_id,
                COALESCE(promo_price, regular_price) AS price,
                observed_at
            FROM price_observations
            ORDER BY listing_id, observed_at DESC
        ),
        best AS (                          
            SELECT DISTINCT ON (l.product_id)
                l.product_id, latest.price, s.city, s.name
            FROM latest
            JOIN listings l ON latest.listing_id = l.id
            JOIN stores s   ON l.store_id = s.id
            ORDER BY l.product_id, latest.price, s.city
        ),
        checked AS (                      
            SELECT product_id, max(last_checked_at) AS last_checked_at
            FROM listings
            GROUP BY product_id
        )
        SELECT p.id AS product_id, p.name, p.brand, p.size, p.image_url,
               best.price AS best_price, best.city AS best_store, best.name AS best_store_name,
               checked.last_checked_at
        FROM watchlist w
        JOIN products p   ON w.product_id = p.id
        LEFT JOIN best    ON best.product_id = p.id
        LEFT JOIN checked ON checked.product_id = p.id
        ORDER BY p.name
        """,{"user_id":user_id,"product_id":product_id}
    ).fetchall()


# Gets items in watchlist and tracks what the best price is right now
@router.get("", response_model=list[WatchlistItem])
def get_watchlist(
    user: dict = Depends(get_current_user),
    conn: psycopg.Connection = Depends(get_conn),
):
    """Everything the user is watching, with the cheapest latest price across stores."""
    return fetch_watchlist(conn,user["id"])


# Add product to watchlist
@router.post("", response_model=WatchlistItem, status_code=201)
def add_to_watchlist(
    body: WatchlistAdd,
    user: dict = Depends(get_current_user),
    conn: psycopg.Connection = Depends(get_conn),
    kroger: KrogerClient = Depends(get_kroger),
    walmart: WalmartClient = Depends(get_walmart),
):
    """Watch a product from a search result. Starts tracking it at every store."""
    stores = conn.execute(                                         # CHANGED: Kroger stores only
        """
        SELECT s.external_location_id
        FROM stores s
        JOIN retailers r ON s.retailer_id = r.id
        WHERE r.name = 'Smith''s'
        ORDER BY s.id
        """
    ).fetchall()
    product = None
    fetched = {}   # store location id -> Kroger response, reused for the first prices below
    failures = 0
    for store in stores:
        location_id = store["external_location_id"]
        try:
            product = kroger.get_product(body.kroger_product_id, location_id)
        except KrogerError:
            failures += 1
            continue
        fetched[location_id] = product
        if product is not None:
            break
    if product is None and failures == 0:
        raise HTTPException(status_code=404, detail="Product not found")
    if product is None:
        raise HTTPException(status_code=503, detail=f"Couldn't reach {failures} of {len(stores)} stores. Try again in a minute.")
    if not product.upc:
        raise HTTPException(status_code=422,detail="This product has no UPC, so it can't be tracked")

    walmart_item = None
    try:
        walmart_item = walmart.get_by_upc(product.upc)
    except WalmartError:
        log.exception("Walmart lookup failed for UPC %s",product.upc)

    product_id = track_product(conn,product)
    if walmart_item is not None:
        add_walmart_listing(conn,product_id,walmart_item)
    conn.execute(
        """
        INSERT INTO watchlist_items (user_id, product_id)
        VALUES (%s,%s)
        ON CONFLICT (user_id, product_id) DO UPDATE
        SET active = true
        """,(user["id"],product_id)
    )
    # Commit now so the item stays on the watchlist even if a price check below fails.
    conn.commit()
    # A product new to Tagvello has no prices yet, so record a first price at every
    # store. Already-tracked products are skipped (no API calls).
    record_first_prices(conn, kroger, product_id, fetched,walmart_item)
    return fetch_watchlist(conn,user["id"],product_id)[0]

def _watched_ids(conn: psycopg.Connection, user_id) -> list[int]:
    """Product ids on this user's watchlist (removed items don't count)."""
    rows = conn.execute(
        "SELECT product_id FROM watchlist_items WHERE user_id = %s AND active",
        (user_id,),
    ).fetchall()
    return [r["product_id"] for r in rows]


@router.get("/stats", response_model=list[DealStats])
def watchlist_stats(
    user: dict = Depends(get_current_user),
    conn: psycopg.Connection = Depends(get_conn),
):
    """Deal stats for every watched product, one row per product per store."""
    return fetch_deal_stats(conn, _watched_ids(conn, user["id"]))


@router.get("/stores", response_model=list[StorePrice])
def watchlist_stores(
    user: dict = Depends(get_current_user),
    conn: psycopg.Connection = Depends(get_conn),
):
    """Latest price at every store for every watched product."""
    return fetch_store_prices(conn, _watched_ids(conn, user["id"]))

# remove an item from a user's watchlist
@router.delete("/{product_id}", status_code=204)
def remove_from_watchlist(
    product_id: int,
    user: dict = Depends(get_current_user),
    conn: psycopg.Connection = Depends(get_conn),
):
    """Stop watching a product. Use soft delete: sets active = false. Alert rules 
    are left alone, so the alert checker must skip inactive items. Returns 204 if 
    successful, 404 if item wasn't on the list."""

    cur = conn.execute(
        """
        UPDATE watchlist_items
        SET active = false
        WHERE product_id = %s 
            AND user_id = %s
            AND active = true
        """,(product_id,user["id"])
    )
    if cur.rowcount == 0:
        raise HTTPException(status_code=404,detail="Product not on watchlist")
    return Response(status_code=204)

#TODO: make sure that the alert checker must filter on active (enabled) or else 
# a person could get an alert for something not on their watchlist
