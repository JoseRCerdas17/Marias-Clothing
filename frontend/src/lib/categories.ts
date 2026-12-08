export const CANONICAL_CATEGORIES = [
  { name: "Tops", slug: "tops" },
  { name: "Pantalones", slug: "pantalones" },
  { name: "Faldas", slug: "faldas" },
  { name: "Vestidos", slug: "vestidos" },
  { name: "Conjuntos", slug: "conjuntos" },
  { name: "Trajes de baño", slug: "trajes-de-bano" },
] as const;

export function canonicalCategory(slug: string) {
  return CANONICAL_CATEGORIES.find((category) => category.slug === slug);
}
