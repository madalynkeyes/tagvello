"""Product search, store comparison, price history, and deal stats."""

import psycopg
import logging
import requests
from fastapi import APIRouter, Depends, HTTPException, Query

from app.db import get_conn
from app.deps import get_kroger, get_walmart
from app.kroger import KrogerClient
from app.schemas import DealStats, ListingLink, PricePoint, SearchResult, Store, StorePrice
from app.upc import to_upca
from app.walmart import WalmartClient, WalmartError, WalmartItem

log = logging.getLogger(__name__)

router = APIRouter(prefix="/products", tags=["products"])


def _require_product(conn: psycopg.Connection, product_id: int) -> None:
    """404 if we don't track this product, instead of quietly returning an empty list."""
    if conn.execute("SELECT 1 FROM products WHERE id = %s", (product_id,)).fetchone() is None:
        raise HTTPException(status_code=404, detail="Product not found")


# Search Smith's products by keyword, priced at one store.
@router.get("/search", response_model=list[SearchResult])
def search_products(
    q: str = Query(min_length=2, description="Search term, e.g. 'cheddar'"),
    store_id: int | None = Query(None, description="Tagvello store id to price at (default: first store)"),
    conn: psycopg.Connection = Depends(get_conn),
    kroger: KrogerClient = Depends(get_kroger),
    walmart: WalmartClient = Depends(get_walmart)
):
    """Search Smith's products by keyword, priced at one store."""
    if store_id is None:
        store = conn.execute("SELECT external_location_id FROM stores ORDER BY id LIMIT 1").fetchone()
    else:
        store = conn.execute("SELECT external_location_id FROM stores WHERE id = %s", (store_id,)).fetchone()
    if store is None:
        raise HTTPException(status_code=404, detail="Store not found")

    kroger_items =  kroger.search_products(q, store["external_location_id"],limit=20)

    try:
        walmart_items = walmart.search(q, limit=20)
    except (WalmartError, requests.RequestException):
        log.exception("Walmart search failed for %r",q)
        walmart_items = []

    return merge_results(kroger_items, walmart_items)
    

def merge_results(kroger_items, walmart_items) -> list[SearchResult]:
    results = []
    w_items = {}
    for item in walmart_items:
        upca = to_upca(item.upc)
        if upca is not None:
            w_items[upca] = item

    for k_item in kroger_items:
        match = w_items.pop(to_upca(k_item.upc), None)
        results.append(SearchResult(
            kroger_product_id=k_item.product_id,
            walmart_item_id=match.item_id if match else None,
            walmart_price=match.sale_price if match and match.sold_by_walmart else None,
            walmart_url=match.url if match else None,
            upc=k_item.upc,
            name=k_item.description,
            brand=k_item.brand,
            size=k_item.size,
            image_url=k_item.image_url,
            regular_price=k_item.regular_price,
            promo_price=k_item.promo_price,
            price=k_item.effective_price,
        ))
    for w_item in w_items.values():
        if not w_item.sold_by_walmart:
            continue
        results.append(SearchResult(
            kroger_product_id=None,
            walmart_item_id=w_item.item_id,
            walmart_price=w_item.sale_price,
            walmart_url=w_item.url,
            upc=w_item.upc,
            name=w_item.name,
            brand=w_item.brand,
            size=w_item.size,
            image_url=w_item.image_url,
            regular_price=None,
            promo_price=None,
            price=None,
        ))
    return results





# Compare the latest price at each store for a product id, cheapest first.
# Every store Tagvello checks, so the website can show a box for each one
# (even a store with no price yet for a product). Declared before the
# /{product_id} routes so "stores" isn't read as a product id.
@router.get("/stores", response_model=list[Store])
def list_stores(conn: psycopg.Connection = Depends(get_conn)):
    """Every store Tagvello checks: physical stores first, then online stores."""
    return conn.execute(
        """
        SELECT s.id AS store_id, s.name, s.city, r.name AS retailer, s.is_online
        FROM stores s
        JOIN retailers r ON s.retailer_id = r.id
        ORDER BY s.is_online, s.id
        """
    ).fetchall()


@router.get("/{product_id}/links", response_model=list[ListingLink])
def product_links(product_id: int, conn: psycopg.Connection = Depends(get_conn)):
    """Product page links at every store that has one, including stores with no price
    yet (e.g. Walmart.com when an outside seller has the listing)."""
    _require_product(conn, product_id)
    return conn.execute(
        """
        SELECT DISTINCT ON (l.store_id) l.store_id, l.url
        FROM listings l
        WHERE l.product_id = %s AND l.url IS NOT NULL
        ORDER BY l.store_id, l.id
        """,
        (product_id,),
    ).fetchall()


@router.get("/{product_id}/stores", response_model=list[StorePrice])
def compare_stores(product_id: int, conn: psycopg.Connection = Depends(get_conn)):
    """Latest price at each store, cheapest first."""
    _require_product(conn, product_id)
    return fetch_store_prices(conn,[product_id])

def fetch_store_prices(conn:psycopg.Connection,product_ids:list[int]):
    return conn.execute(
        """
        WITH latest AS (
            SELECT DISTINCT ON (listing_id)
                listing_id,
                COALESCE(promo_price, regular_price) AS price,
                regular_price,
                promo_price,
                observed_at
            FROM price_observations
            ORDER BY listing_id, observed_at DESC
        )
        SELECT s.id AS store_id, s.city, s.name AS store_name, r.name AS retailer, s.is_online, l.url,
               latest.price, latest.regular_price,
               latest.promo_price, latest.observed_at, l.product_id
        FROM latest
        JOIN listings l  ON latest.listing_id = l.id
        JOIN stores s    ON l.store_id = s.id
        JOIN retailers r ON s.retailer_id = r.id
        WHERE l.product_id = ANY(%s)
        ORDER BY l.product_id, latest.price, s.city
        """,
        (product_ids,),
    ).fetchall()


# Get all the recorded prices for this product at every store over the last 'days' days
@router.get("/{product_id}/history", response_model=list[PricePoint])
def price_history(
    product_id: int,
    days: int = Query(30, ge=1, le=365),
    conn: psycopg.Connection = Depends(get_conn),
):
    """Every recorded price for this product at every store over the last `days` days."""
    _require_product(conn, product_id)
    return conn.execute(
        """
        SELECT s.id AS store_id, s.city, s.name AS store_name, r.name AS retailer, s.is_online,
        COALESCE(po.promo_price, po.regular_price) AS price,
        po.observed_at
        FROM price_observations po
        JOIN listings l ON po.listing_id = l.id
        JOIN stores s ON l.store_id = s.id
        JOIN retailers r ON s.retailer_id = r.id
        WHERE l.product_id = %s AND po.observed_at > NOW() - make_interval(days => %s)
        ORDER BY po.observed_at, s.id;"""
        ,(product_id, days,)
    ).fetchall()




# Determine if the current price is a good deal, compared to the last 30 days of prices. One row per store.
@router.get("/{product_id}/stats", response_model=list[DealStats])
def deal_stats(product_id: int, conn: psycopg.Connection = Depends(get_conn)):
    """Is the current price a good deal? One row per store."""
    _require_product(conn, product_id)
    return fetch_deal_stats(conn, [product_id])   # ← a list with one ID in it

def fetch_deal_stats(conn:psycopg.Connection, product_ids: list[int]):
    """Deal stats for one or more products. One row per product per store."""
    return conn.execute(
        """
        WITH latest AS (     -- query 1
            SELECT DISTINCT ON (listing_id)
            listing_id,
            COALESCE(promo_price, regular_price) AS price,
            observed_at,
            regular_price,
            promo_price
            FROM price_observations
            ORDER BY listing_id, observed_at DESC                                 
        ),
        stats AS (
            SELECT
                listing_id,
                min(COALESCE(promo_price,regular_price))            AS low_30d,
                max(COALESCE(promo_price,regular_price))            AS high_30d,
                avg(COALESCE(promo_price,regular_price))            AS avg_raw,   
                round(avg(COALESCE(promo_price,regular_price)), 2)  AS avg_30d,
                COUNT(*) AS n_obs,
                min(observed_at) AS first_seen   
            FROM price_observations
            WHERE observed_at > (NOW() - INTERVAL '30 days')   
            GROUP BY listing_id
        ),
        scored AS (
            SELECT
            s.city,
            s.name AS store_name,
            r.name AS retailer,
            s.is_online,
            s.id AS store_id,
            latest.price,
            stats.avg_30d,
            stats.low_30d,
            stats.high_30d,
            round((latest.price - stats.avg_raw) / stats.avg_raw * 100, 1)   AS pct_vs_avg,
            latest.price <= stats.low_30d AND stats.low_30d < stats.high_30d  AS is_lowest_30d,
            latest.regular_price,
            latest.promo_price,
            stats.n_obs,
            stats.first_seen,
            (latest.promo_price IS NOT NULL AND latest.promo_price < latest.regular_price) AS on_sale,
            l.product_id
            FROM latest
            JOIN stats      ON latest.listing_id = stats.listing_id
            JOIN listings l ON stats.listing_id = l.id
            JOIN stores s   ON l.store_id = s.id
            JOIN retailers r ON s.retailer_id = r.id
            WHERE l.product_id = ANY(%s)
        )
        SELECT 
            *,
            CASE
                WHEN n_obs < 3 OR first_seen > now() - interval '7 days' THEN 'not_enough_data'
                WHEN is_lowest_30d OR pct_vs_avg <= -5                   THEN 'buy'
                WHEN on_sale AND pct_vs_avg > -2                         THEN 'fake_sale'
                WHEN pct_vs_avg >= 5                                     THEN 'wait'
                ELSE 'fair'
            END AS recommendation
        FROM scored
        ORDER BY pct_vs_avg;
    """, (product_ids,)           
    ).fetchall()

