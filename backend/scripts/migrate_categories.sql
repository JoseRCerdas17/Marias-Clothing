-- READ-ONLY production helper.
-- Run after a backup to review every product before manually reassigning any
-- legacy category. This script intentionally contains no UPDATE/DELETE.

SELECT
    p.id,
    p.name,
    p.is_active AS active,
    c.name AS current_category,
    c.slug AS current_category_slug
FROM products AS p
LEFT JOIN categories AS c ON c.id = p.category_id
ORDER BY p.id;

SELECT
    c.name AS category,
    c.slug AS category_slug,
    COUNT(p.id) AS product_count
FROM categories AS c
LEFT JOIN products AS p ON p.category_id = c.id
GROUP BY c.id, c.name, c.slug
UNION ALL
SELECT 'Sin categoría', '', COUNT(*)
FROM products
WHERE category_id IS NULL
ORDER BY category;
