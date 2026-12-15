"""
Show what Walmart's API says about every Walmart.com listing Tagvello tracks:
price fields, who sells it, and how it's offered. For checking prices against walmart.com.

Run from backend\\ with the venv active:
    python scripts/walmart_inspect.py            # summary line per item
    python scripts/walmart_inspect.py --full     # plus the full JSON of the first item
"""

import json
import os
import sys
from pathlib import Path

import psycopg
from dotenv import load_dotenv

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
load_dotenv(Path(__file__).resolve().parents[2] / ".env")

from app.walmart import WalmartClient  # noqa: E402


def main() -> None:
    with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
        rows = conn.execute(
            """
            SELECT l.external_product_id, p.name
            FROM listings l
            JOIN retailers r ON r.id = l.retailer_id
            JOIN products p  ON p.id = l.product_id
            WHERE r.name = 'Walmart'
            ORDER BY p.name
            """
        ).fetchall()
    if not rows:
        sys.exit("No Walmart.com listings in this database.")

    items = WalmartClient.from_env()._get("/items", {"ids": ",".join(r[0] for r in rows)}).get("items", [])
    for i in items:
        print(
            f"{i.get('itemId')} | {i.get('name', '')[:40]}\n"
            f"    salePrice {i.get('salePrice')} | msrp {i.get('msrp')} | offerType {i.get('offerType')}"
            f" | marketplace {i.get('marketplace')} | sellerInfo {i.get('sellerInfo')}"
            f" | stock {i.get('stock')} | availableOnline {i.get('availableOnline')}"
            f" | size {i.get('size')}"
        )
    if "--full" in sys.argv and items:
        print("\nFull JSON of the first item:\n" + json.dumps(items[0], indent=1))


if __name__ == "__main__":
    main()
