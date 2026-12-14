"""
Check that the Walmart I/O Affiliate API credentials work, before building on them.

  1. Signs a request with your private key and searches walmart.com.
  2. Looks one result up again by UPC (how Tagvello will match Kroger products).
  3. If you pass a Kroger UPC, checks whether Walmart sells that same product.

Run from backend\\ with the venv active:
    python scripts/walmart_smoke_test.py
    python scripts/walmart_smoke_test.py "cheddar cheese"
    python scripts/walmart_smoke_test.py "cheddar cheese" 0001111060903
"""

import sys
from pathlib import Path

from dotenv import load_dotenv

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
load_dotenv(Path(__file__).resolve().parents[2] / ".env")

from app.upc import to_upca  # noqa: E402
from app.walmart import WalmartClient, WalmartError  # noqa: E402


def main() -> None:
    term = sys.argv[1] if len(sys.argv) > 1 else "cheddar cheese"
    kroger_upc = sys.argv[2] if len(sys.argv) > 2 else None

    try:
        client = WalmartClient.from_env()
    except WalmartError as e:
        sys.exit(f"Setup problem: {e}")

    print(f'1. Searching walmart.com for "{term}":')
    try:
        items = client.search(term, limit=5)
    except WalmartError as e:
        sys.exit(
            f"   Failed: {e}\n"
            "   401/403 usually means the consumer ID, key version, or private key doesn't match\n"
            "   the public key you uploaded (or you used the Stage consumer ID instead of Production)."
        )
    if not items:
        sys.exit("   Signed in fine, but no results. Try another search term.")
    for item in items:
        print(f"   {item.item_id:>12}  ${item.sale_price}  UPC {item.upc}  {item.name[:60]}")

    first = next((i for i in items if i.upc), None)
    if first:
        print(f"\n2. Looking up UPC {first.upc} again:")
        again = client.get_by_upc(first.upc)
        print(f"   {'Found: ' + again.name[:60] + f' ${again.sale_price}' if again else 'Not found'}")

    if kroger_upc:
        print(f"\n3. Does Walmart sell Kroger UPC {kroger_upc} (UPC-A {to_upca(kroger_upc)})?")
        match = client.get_by_upc(kroger_upc)
        if match:
            same = to_upca(match.upc) == to_upca(kroger_upc)
            print(f"   Yes: {match.name[:60]} ${match.sale_price} (same UPC-A: {same})")
        else:
            print("   Not found on walmart.com (store brands like Kroger's won't be there)")

    print("\nWalmart API is working.")


if __name__ == "__main__":
    main()
