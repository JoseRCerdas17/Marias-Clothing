-- Manual, idempotent backfill for existing products.
-- Review DATABASE_URL and take a backup before running this in production.
-- This file is never executed by the API or Alembic automatically.

-- PostgreSQL:
UPDATE products
SET stock_quantity = CASE WHEN is_sold IS TRUE THEN 0 ELSE 1 END
WHERE stock_quantity IS NULL;

-- SQLite (run this statement instead of the PostgreSQL statement above):
-- UPDATE products
-- SET stock_quantity = CASE WHEN is_sold = 1 THEN 0 ELSE 1 END
-- WHERE stock_quantity IS NULL;
