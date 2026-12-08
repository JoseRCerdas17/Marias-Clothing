-- OPTIONAL LOCAL-ONLY migration. Do not run this script against production.
-- Back up the local SQLite database first. The statements are also valid for
-- PostgreSQL. They update only the approved local product assignments.

BEGIN;

-- Before counts.
SELECT c.slug AS category_slug, COUNT(p.id) AS product_count
FROM categories AS c
LEFT JOIN products AS p ON p.category_id = c.id
GROUP BY c.id, c.slug
UNION ALL
SELECT 'sin-categoria', COUNT(*) FROM products WHERE category_id IS NULL
ORDER BY category_slug;

UPDATE products
SET category_id = (SELECT id FROM categories WHERE slug = 'vestidos')
WHERE id IN (1, 5, 6, 7, 14, 17, 18, 20, 21, 22, 34, 35);

UPDATE products
SET category_id = (SELECT id FROM categories WHERE slug = 'faldas')
WHERE id IN (3);

UPDATE products
SET category_id = (SELECT id FROM categories WHERE slug = 'tops')
WHERE id IN (2, 8, 9, 10, 15, 16, 19, 23, 24, 25, 26, 27, 28, 31, 32, 33, 39);

UPDATE products
SET category_id = (SELECT id FROM categories WHERE slug = 'conjuntos')
WHERE id IN (4, 11, 12, 13, 29, 30, 36, 37, 38);

UPDATE products
SET category_id = (SELECT id FROM categories WHERE slug = 'pantalones')
WHERE id IN (40);

-- After counts and full result.
SELECT c.slug AS category_slug, COUNT(p.id) AS product_count
FROM categories AS c
LEFT JOIN products AS p ON p.category_id = c.id
GROUP BY c.id, c.slug
UNION ALL
SELECT 'sin-categoria', COUNT(*) FROM products WHERE category_id IS NULL
ORDER BY category_slug;

SELECT p.id, p.name, p.is_active AS active, c.name AS category, c.slug AS category_slug
FROM products AS p
LEFT JOIN categories AS c ON c.id = p.category_id
ORDER BY p.id;

COMMIT;
