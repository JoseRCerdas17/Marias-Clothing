-- Relleno manual de products.sold_at para productos ya vendidos.
-- NUNCA lo ejecuta la API ni Alembic automáticamente.
-- Revisa DATABASE_URL y haz un respaldo antes de correrlo en producción.
-- La fecha propuesta es la fecha de la transacción de ingreso vinculada más
-- temprana (categoría "Venta" o "Saldo de apartado"). Los productos vendidos
-- sin transacción vinculada quedan en NULL ("sin fecha") a propósito.
--
-- PASO 1 (solo lectura): ejecuta UNA de las dos variantes SELECT según tu motor
-- y revisa la lista antes de actualizar nada.
--
-- SQLite:
SELECT
    p.id,
    p.name,
    p.sold_at AS sold_at_actual,
    (
        SELECT MIN(t.date)
        FROM transactions t
        WHERE t.product_id = p.id
          AND t.type = 'ingreso'
          AND t.category IN ('Venta', 'Saldo de apartado')
    ) AS proposed_sold_at
FROM products p
WHERE p.is_sold = 1
  AND p.sold_at IS NULL
ORDER BY p.id;

-- SQLite: cuántas vendidas se quedan en NULL (sin transacción vinculada):
SELECT COUNT(*) AS vendidas_que_quedan_sin_fecha
FROM products p
WHERE p.is_sold = 1
  AND p.sold_at IS NULL
  AND NOT EXISTS (
      SELECT 1
      FROM transactions t
      WHERE t.product_id = p.id
        AND t.type = 'ingreso'
        AND t.category IN ('Venta', 'Saldo de apartado')
  );

-- PostgreSQL:
SELECT
    p.id,
    p.name,
    p.sold_at AS sold_at_actual,
    (
        SELECT MIN(t.date)
        FROM transactions t
        WHERE t.product_id = p.id
          AND t.type = 'ingreso'
          AND t.category IN ('Venta', 'Saldo de apartado')
    ) AS proposed_sold_at
FROM products p
WHERE p.is_sold IS TRUE
  AND p.sold_at IS NULL
ORDER BY p.id;

-- PostgreSQL: cuántas vendidas se quedan en NULL (sin transacción vinculada):
SELECT COUNT(*) AS vendidas_que_quedan_sin_fecha
FROM products p
WHERE p.is_sold IS TRUE
  AND p.sold_at IS NULL
  AND NOT EXISTS (
      SELECT 1
      FROM transactions t
      WHERE t.product_id = p.id
        AND t.type = 'ingreso'
        AND t.category IN ('Venta', 'Saldo de apartado')
  );

-- PASO 2: solo después de revisar el PASO 1, descomenta UNA variante UPDATE
-- (la de tu motor) dentro de su transacción. Es idempotente: solo toca
-- productos vendidos con sold_at NULL, así que correrlo dos veces no cambia
-- nada la segunda vez.
--
-- SQLite:
-- BEGIN TRANSACTION;
-- UPDATE products
-- SET sold_at = (
--     SELECT MIN(t.date)
--     FROM transactions t
--     WHERE t.product_id = products.id
--       AND t.type = 'ingreso'
--       AND t.category IN ('Venta', 'Saldo de apartado')
-- )
-- WHERE is_sold = 1
--   AND sold_at IS NULL
--   AND EXISTS (
--       SELECT 1
--       FROM transactions t
--       WHERE t.product_id = products.id
--         AND t.type = 'ingreso'
--         AND t.category IN ('Venta', 'Saldo de apartado')
--   );
-- COMMIT;
--
-- PostgreSQL:
-- BEGIN;
-- UPDATE products p
-- SET sold_at = sub.proposed_sold_at
-- FROM (
--     SELECT t.product_id, MIN(t.date) AS proposed_sold_at
--     FROM transactions t
--     WHERE t.type = 'ingreso'
--       AND t.category IN ('Venta', 'Saldo de apartado')
--     GROUP BY t.product_id
-- ) sub
-- WHERE p.id = sub.product_id
--   AND p.is_sold IS TRUE
--   AND p.sold_at IS NULL;
-- COMMIT;
