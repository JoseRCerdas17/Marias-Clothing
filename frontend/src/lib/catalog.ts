import { Product } from "@/lib/api";

export const SOLD_PRODUCT_LIMIT = 12;

export function sortPublicProducts(products: Product[]) {
  const activeProducts = products.filter((product) => product.is_active);
  const available = activeProducts.filter((product) => !product.is_sold && !product.is_reserved);
  const reserved = activeProducts.filter((product) => !product.is_sold && product.is_reserved);
  const sold = activeProducts.filter((product) => product.is_sold);
  const newest = (a: Product, b: Product) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime() || b.id - a.id;
  return [...available.sort(newest), ...reserved.sort(newest), ...sold.sort(newest).slice(0, SOLD_PRODUCT_LIMIT)];
}
