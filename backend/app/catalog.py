"""Saving Kroger products into Tagvello's catalog. Shared by the API and scripts."""

import psycopg

from app.kroger import KrogerProduct
from app.upc import to_upca
from app.walmart import WalmartItem


def track_product(conn: psycopg.Connection, product: KrogerProduct) -> int:
    """Upsert a product and a listing for it at every Smith's store.

    Runs inside the caller's transaction (the caller commits).
    Expects dict rows (row_factory=dict_row). Returns the Tagvello product id.
    """
    if not product.upc:
        raise ValueError(f"Can't track a product with no UPC: {product.description}")

    retailer = conn.execute(
        "SELECT id, website FROM retailers WHERE name = %s", ("Smith's",)
    ).fetchone()
    retailer_id = retailer["id"]
    # One product page for every Smith's store (the site picks the store, not the URL).
    url = (retailer["website"] or "").rstrip("/") + product.page_path if product.page_path and retailer["website"] else None

    store_ids = [
        row["id"]
        for row in conn.execute(
            "SELECT id FROM stores WHERE retailer_id = %s", (retailer_id,)
        ).fetchall()
    ]

    product_id = conn.execute(
        """
        INSERT INTO products (name, brand, gtin, size, category, image_url)
        VALUES (%s, %s, %s, %s, %s, %s)
        ON CONFLICT (gtin) DO UPDATE
        SET name = EXCLUDED.name, image_url = EXCLUDED.image_url
        RETURNING id
        """,
        (product.description, product.brand, to_upca(product.upc),
         product.size, product.category, product.image_url),
    ).fetchone()["id"]

    for store_id in store_ids:
        conn.execute(
            """
            INSERT INTO listings (product_id, retailer_id, store_id, external_product_id, url)
            VALUES (%s, %s, %s, %s, %s)
            ON CONFLICT (retailer_id, store_id, external_product_id)
            DO UPDATE SET url = COALESCE(EXCLUDED.url, listings.url)
            """,
            (product_id, retailer_id, store_id, product.product_id, url),
        )

    return product_id

def add_walmart_listing(conn: psycopg.Connection, product_id: int, item: WalmartItem) -> int:
    """Upsert the Walmart.com listing for a product Walmart sells. Returns the listing id."""
    store = conn.execute(
        """
        SELECT s.id, s.retailer_id
        FROM stores s
        JOIN retailers r ON s.retailer_id = r.id
        WHERE r.name = 'Walmart' AND s.is_online
        """
    ).fetchone()
    if store is None:
        raise RuntimeError("No Walmart.com store row. Run migrations/003_walmart.sql")
    
    return conn.execute(
        """
        INSERT INTO listings (product_id, retailer_id, store_id, external_product_id, url)
        VALUES (%s, %s, %s, %s, %s)
        ON CONFLICT (retailer_id, store_id, external_product_id)
        DO UPDATE SET url = EXCLUDED.url
        RETURNING id
        """,
        (product_id, store["retailer_id"], store["id"], item.item_id, item.url),
    ).fetchone()["id"]
    