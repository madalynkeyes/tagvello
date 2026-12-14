-- Add the North Ogden Smith's Marketplace (Kroger locationId 70600279) and give it a
-- listing for every product already tracked at the other Smith's stores, so existing
-- watchlist items get priced there too (track_product only adds listings for stores
-- that exist when a product is first tracked).
-- Safe to run more than once. Run on local Docker, the test database, and RDS.

BEGIN;

-- 1. The store
INSERT INTO stores (retailer_id, external_location_id, name, address_line1, city, state, postal_code)
SELECT r.id, '70600279', 'North Ogden Smith''s', '2434 N 400 E', 'North Ogden', 'UT', '84414'
FROM retailers r
WHERE r.name = 'Smith''s'
ON CONFLICT (retailer_id, external_location_id) DO NOTHING;

-- 2. Backfill: one listing at the new store for each product listed at any Smith's store.
--    Kroger product ids are the same at every store, so reuse external_product_id.
--    DISTINCT because each product already has a listing at several stores.
INSERT INTO listings (product_id, retailer_id, store_id, external_product_id)
SELECT DISTINCT l.product_id, l.retailer_id, new_store.id, l.external_product_id
FROM listings l
JOIN stores new_store
  ON new_store.retailer_id = l.retailer_id
 AND new_store.external_location_id = '70600279'
WHERE l.store_id IS NOT NULL
  AND l.store_id <> new_store.id
ON CONFLICT (retailer_id, store_id, external_product_id) DO NOTHING;

COMMIT;
