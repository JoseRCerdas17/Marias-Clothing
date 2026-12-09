'use client';

import { useMemo, useState } from "react";
import PublicProductCard from "@/components/PublicProductCard";
import { Product } from "@/lib/api";
import { sortPublicProducts } from "@/lib/catalog";
import { CANONICAL_CATEGORIES } from "@/lib/categories";

export default function ProductFilters({ products, siteOrigin }: { products: Product[]; siteOrigin: string }) {
  const [category, setCategory] = useState("all");
  const [size, setSize] = useState("all");
  const [availability, setAvailability] = useState("all");
  const [sort, setSort] = useState("newest");

  const categories = useMemo(
    () => CANONICAL_CATEGORIES.filter((category) => products.some((product) => product.category_name === category.name)), [products],
  );
  const sizes = useMemo(
    () => Array.from(new Set(products.flatMap((product) => product.sizes))).sort(),
    [products],
  );

  const filteredProducts = useMemo(() => {
    const result = sortPublicProducts(products).filter((product) => {
      const matchesCategory = category === "all" || product.category_name === category;
      const matchesSize = size === "all" || product.sizes.includes(size);
       const matchesAvailability = availability === "all" || (availability === "available" ? !product.is_sold && !product.is_reserved : availability === "reserved" ? product.is_reserved : product.is_sold);
      return matchesCategory && matchesSize && matchesAvailability;
    });

    return result.sort((a, b) => {
      const availabilityOrder = Number(a.is_sold) - Number(b.is_sold);
      if (availabilityOrder !== 0) return availabilityOrder;
      if (sort === "price-low") return a.price - b.price;
      if (sort === "price-high") return b.price - a.price;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime() || b.id - a.id;
    });
  }, [availability, category, products, size, sort]);

  return (
    <>
      <div className="mb-8 grid grid-cols-1 gap-3 rounded-[18px] border border-white/10 bg-white/[0.03] p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-2 text-[12px] uppercase tracking-[0.12em] text-iron-gray">
           Categoría
          <select className="admin-input text-sm normal-case tracking-normal" value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="all">Todas</option>
             {categories.map((item) => <option key={item.slug} value={item.name}>{item.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-2 text-[12px] uppercase tracking-[0.12em] text-iron-gray">
           Talla
          <select className="admin-input text-sm normal-case tracking-normal" value={size} onChange={(event) => setSize(event.target.value)}>
            <option value="all">Todas</option>
            {sizes.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-2 text-[12px] uppercase tracking-[0.12em] text-iron-gray">
           Disponibilidad
          <select className="admin-input text-sm normal-case tracking-normal" value={availability} onChange={(event) => setAvailability(event.target.value)}>
            <option value="all">Todos</option>
           <option value="available">Disponibles</option>
           <option value="reserved">Apartadas</option>
           <option value="sold">Vendidos</option>
          </select>
        </label>
        <label className="flex flex-col gap-2 text-[12px] uppercase tracking-[0.12em] text-iron-gray">
           Ordenar por
          <select className="admin-input text-sm normal-case tracking-normal" value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="newest">Más recientes</option>
            <option value="price-low">Precio: menor a mayor</option>
            <option value="price-high">Precio: mayor a menor</option>
          </select>
        </label>
      </div>

      {filteredProducts.length === 0 ? (
        <div className="py-[80px] text-center text-[15px] text-iron-gray">No hay productos con estos filtros.</div>
      ) : (
        <div className="grid grid-cols-1 gap-[18px] md:grid-cols-2 lg:grid-cols-4">
          {filteredProducts.map((product, index) => <PublicProductCard key={product.id} product={product} showContact siteOrigin={siteOrigin} loading={index < 4 ? "eager" : "lazy"} />)}
        </div>
      )}
    </>
  );
}
