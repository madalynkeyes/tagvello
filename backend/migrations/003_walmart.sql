-- Add Walmart.com into known stores
BEGIN;

-- Mark online stores
ALTER TABLE stores ADD COLUMN IF NOT EXISTS is_online BOOLEAN NOT NULL DEFAULT false;

-- Add Walmart retailer
INSERT INTO retailers (name, website)
VALUES ('Walmart', 'https://www.walmart.com')
ON CONFLICT (name) DO NOTHING;

-- Add Walmart.com row into stores
INSERT INTO stores (retailer_id, external_location_id, name, is_online, address_line1, city, state, postal_code)
SELECT r.id, 'online', 'Walmart.com', true, NULL, NULL, NULL, NULL
FROM retailers r
WHERE r.name = 'Walmart'
ON CONFLICT (retailer_id, external_location_id) DO NOTHING;

-- Change where a price came from
ALTER TABLE price_observations ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'kroger_api'
    CHECK (source IN ('kroger_api', 'walmart_api', 'user_report'));

-- Convert gtin to UPC-A
-- Kroger gtins are 13 digits, zero-padded, with no check digit.
-- UPC-A = the last 11 digits + a check digit.
CREATE FUNCTION pg_temp.upca_from_kroger(kroger_upc TEXT) RETURNS TEXT
LANGUAGE SQL IMMUTABLE AS $$
    SELECT first11 || ((10 - (
               SELECT SUM(substring(first11 FROM pos FOR 1)::int
                          * CASE WHEN pos % 2 = 1 THEN 3 ELSE 1 END)
               FROM generate_series(1, 11) AS pos
           ) % 10) % 10)::text
    FROM (SELECT right(kroger_upc, 11) AS first11) AS d
$$;

UPDATE products
SET gtin = pg_temp.upca_from_kroger(gtin)
WHERE gtin ~ '^[0-9]{13}$';

COMMIT;