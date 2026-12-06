'use client';

import { useMemo, useState } from "react";
import ProductImage from "@/components/ProductImage";
import { formatPrice } from "@/lib/format";

export interface AdminProduct {
  id: number;
  name: string;
  price: number;
  images: string[];
  category_name: string | null;
  is_sold: boolean;
  is_active: boolean;
  stock_quantity: number;
  cost_price: number | null;
}

type Filter = "all" | "available" | "sold";
type PaymentMethod = "efectivo" | "SINPE" | "otro";

function imageSrc(image: string | undefined, apiUrl: string) {
  if (!image) return "";
  return image.startsWith("/product-images/") ? `${apiUrl}${image}` : image;
}

export default function InventoryScreen({ products, apiUrl, token, onReload, onUnauthorized }: { products: AdminProduct[]; apiUrl: string; token: string; onReload: () => Promise<void>; onUnauthorized: () => void }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [costDrafts, setCostDrafts] = useState<Record<number, string>>({});
  const [saleProduct, setSaleProduct] = useState<AdminProduct | null>(null);
  const [salePrice, setSalePrice] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("SINPE");
  const [createIncome, setCreateIncome] = useState(true);
  const [loading, setLoading] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeProducts = products.filter((product) => product.is_active);
  const visibleProducts = useMemo(() => activeProducts.filter((product) => {
    const matchesFilter = filter === "all" || (filter === "available" ? !product.is_sold : product.is_sold);
    return matchesFilter && product.name.toLowerCase().includes(search.toLowerCase().trim());
  }), [activeProducts, filter, search]);
  const availableCount = activeProducts.filter((product) => !product.is_sold).length;
  const availableProducts = activeProducts.filter((product) => !product.is_sold);
  const costValue = availableProducts.reduce((total, product) => total + (product.cost_price || 0), 0);
  const potentialValue = activeProducts.filter((product) => !product.is_sold).reduce((total, product) => total + Math.round(product.price), 0);

  async function request<T>(path: string, options: RequestInit = {}) {
    const response = await fetch(`${apiUrl}${path}`, { ...options, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...options.headers } });
    const data = await response.json().catch(() => null);
    if (response.status === 401) {
      onUnauthorized();
      throw new Error("La sesión administrativa ya no es válida");
    }
    if (!response.ok) throw new Error(data?.detail || "No se pudo completar la solicitud");
    return data as T;
  }

  async function saveCost(product: AdminProduct) {
    const value = costDrafts[product.id] ?? (product.cost_price === null ? "" : String(product.cost_price));
    if (value !== "" && (!Number.isInteger(Number(value)) || Number(value) < 0)) {
      setError("El costo debe ser un entero mayor o igual que 0");
      return;
    }
    setLoading(`cost-${product.id}`);
    setError(null);
    try {
      await request(`/admin/inventory/${product.id}`, { method: "PATCH", body: JSON.stringify({ cost_price: value === "" ? null : Number(value) }) });
      await onReload();
      setNotice("Costo actualizado correctamente");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "No se pudo actualizar el costo");
    } finally {
      setLoading(null);
    }
  }

  async function makeAvailable(product: AdminProduct) {
    setLoading(`available-${product.id}`);
    setError(null);
    try {
      await request(`/admin/inventory/${product.id}`, { method: "PATCH", body: JSON.stringify({ is_sold: false }) });
      await onReload();
      setNotice("Producto disponible. El ingreso de la venta anterior permanece registrado en Finanzas.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "No se pudo marcar el producto como disponible");
    } finally {
      setLoading(null);
    }
  }

  function openSale(product: AdminProduct) {
    setSaleProduct(product);
    setSalePrice(String(Math.round(product.price)));
    setPaymentMethod("SINPE");
    setCreateIncome(true);
    setError(null);
  }

  async function registerSale(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!saleProduct) return;
    const price = Number(salePrice);
    if (!Number.isInteger(price) || price <= 0) {
      setError("El precio de venta debe ser un entero mayor que 0");
      return;
    }
    setLoading("sale");
    setError(null);
    try {
      await request(`/admin/inventory/${saleProduct.id}/sale`, { method: "POST", body: JSON.stringify({ sale_price: price, payment_method: paymentMethod, create_income: createIncome }) });
      setSaleProduct(null);
      await onReload();
      setNotice(createIncome ? "Venta registrada y agregada a Finanzas." : "Venta registrada sin crear un ingreso.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "No se pudo registrar la venta");
    } finally {
      setLoading(null);
    }
  }

  return (
    <section className="space-y-6">
      <header><p className="text-[11px] uppercase tracking-[0.2em] text-gold-accent">Control de prendas</p><h2 className="mt-2 text-[38px] tracking-[-1.16px]" style={{ fontFamily: "var(--font-cormorant)" }}>Inventario</h2></header>
      {notice && <div className="rounded-2xl border border-gold-accent/50 bg-gold-accent/5 px-5 py-4 text-[14px] text-gold-accent">{notice}</div>}
      {error && <div className="rounded-2xl border border-red-400/50 bg-red-400/5 px-5 py-4 text-[14px] text-red-300">{error}</div>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3"><div className="glass rounded-2xl p-5"><p className="text-[11px] uppercase tracking-[0.15em] text-iron-gray">Disponibles</p><p className="mt-2 text-[26px] text-white">{availableCount}</p></div><div className="glass rounded-2xl p-5"><p className="text-[11px] uppercase tracking-[0.15em] text-iron-gray">Valor al costo</p><p className="mt-2 text-[26px] text-gold-accent">{formatPrice(costValue)}</p></div><div className="glass rounded-2xl p-5"><p className="text-[11px] uppercase tracking-[0.15em] text-iron-gray">Valor potencial de venta</p><p className="mt-2 text-[26px] text-gold-accent">{formatPrice(potentialValue)}</p></div></div>
      <div className="flex flex-col gap-3 sm:flex-row"><input className="admin-input min-h-11 flex-1" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar producto" /> <div className="flex gap-2 overflow-x-auto">{(["all", "available", "sold"] as Filter[]).map((item) => <button key={item} type="button" onClick={() => setFilter(item)} className={`min-h-11 whitespace-nowrap rounded-full px-4 text-[12px] ${filter === item ? "bg-white text-black" : "border border-white/15 text-smoke"}`}>{item === "all" ? "Todos" : item === "available" ? "Disponibles" : "Vendidas"}</button>)}</div></div>
      <div className="space-y-3 md:hidden">{visibleProducts.map((product) => <article key={product.id} className="glass rounded-2xl p-4"><div className="flex gap-4"><div className="relative h-28 w-20 shrink-0 overflow-hidden rounded-xl bg-white/5">{product.images[0] && <ProductImage src={imageSrc(product.images[0], apiUrl)} alt={product.name} className="object-cover" />}</div><div className="min-w-0 flex-1"><h3 className="truncate text-white">{product.name}</h3><p className="mt-1 text-[13px] text-smoke">Venta: {formatPrice(Math.round(product.price))}</p><p className="text-[13px] text-smoke">Margen: {product.cost_price === null ? "—" : formatPrice(Math.round(product.price) - product.cost_price)}</p><p className="mt-1 text-[12px] text-iron-gray">{product.is_sold ? "Vendida" : "Disponible"}</p></div></div><div className="mt-4 grid grid-cols-[1fr_auto] gap-2"><input className="admin-input min-h-11 min-w-0" inputMode="numeric" value={costDrafts[product.id] ?? (product.cost_price === null ? "" : String(product.cost_price))} onChange={(event) => setCostDrafts({ ...costDrafts, [product.id]: event.target.value.replace(/\D/g, "") })} placeholder="Costo" /><button type="button" onClick={() => void saveCost(product)} disabled={loading === `cost-${product.id}`} className="min-h-11 rounded-full bg-white px-4 text-[12px] text-black disabled:opacity-50">{loading === `cost-${product.id}` ? "Guardando..." : "Guardar"}</button></div>{product.is_sold ? <button type="button" onClick={() => void makeAvailable(product)} disabled={loading === `available-${product.id}`} className="mt-2 min-h-11 w-full rounded-full border border-gold-accent/40 text-[12px] text-gold-accent disabled:opacity-50">{loading === `available-${product.id}` ? "Actualizando..." : "Marcar disponible"}</button> : <button type="button" onClick={() => openSale(product)} className="mt-2 min-h-11 w-full rounded-full bg-gold-accent text-[12px] text-black">Registrar venta</button>}</article>)}</div>
      <div className="glass hidden overflow-x-auto rounded-3xl p-5 md:block"><table className="w-full text-left text-[13px]"><thead className="text-iron-gray"><tr><th className="pb-3">Producto</th><th className="pb-3">Estado</th><th className="pb-3">Costo</th><th className="pb-3">Precio</th><th className="pb-3">Margen</th><th className="pb-3 text-right">Acción</th></tr></thead><tbody>{visibleProducts.map((product) => <tr key={product.id} className="border-t border-white/10"><td className="py-3"><div className="flex items-center gap-3"><div className="relative h-12 w-10 overflow-hidden rounded-lg bg-white/5">{product.images[0] && <ProductImage src={imageSrc(product.images[0], apiUrl)} alt={product.name} className="object-cover" />}</div><span className="text-white">{product.name}</span></div></td><td className="py-3 text-smoke">{product.is_sold ? "Vendida" : "Disponible"}</td><td className="py-3"><div className="flex gap-2"><input className="admin-input min-h-11 w-28" inputMode="numeric" value={costDrafts[product.id] ?? (product.cost_price === null ? "" : String(product.cost_price))} onChange={(event) => setCostDrafts({ ...costDrafts, [product.id]: event.target.value.replace(/\D/g, "") })} placeholder="—" /><button type="button" onClick={() => void saveCost(product)} disabled={loading === `cost-${product.id}`} className="min-h-11 rounded-full border border-white/15 px-3 text-[12px] text-smoke disabled:opacity-50">{loading === `cost-${product.id}` ? "..." : "Guardar"}</button></div></td><td className="py-3 text-smoke">{formatPrice(Math.round(product.price))}</td><td className="py-3 text-gold-accent">{product.cost_price === null ? "—" : formatPrice(Math.round(product.price) - product.cost_price)}</td><td className="py-3 text-right">{product.is_sold ? <button type="button" onClick={() => void makeAvailable(product)} disabled={loading === `available-${product.id}`} className="min-h-11 rounded-full border border-gold-accent/40 px-4 text-[12px] text-gold-accent">{loading === `available-${product.id}` ? "..." : "Disponible"}</button> : <button type="button" onClick={() => openSale(product)} className="min-h-11 rounded-full bg-gold-accent px-4 text-[12px] text-black">Registrar venta</button>}</td></tr>)}</tbody></table></div>
      {visibleProducts.length === 0 && <div className="glass rounded-2xl p-8 text-center text-[14px] text-iron-gray">No hay productos que coincidan.</div>}
      {saleProduct && <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm md:items-center md:p-5"><form onSubmit={registerSale} className="mb-[calc(4.5rem+env(safe-area-inset-bottom))] flex max-h-[calc(100dvh-5.5rem-env(safe-area-inset-bottom))] w-full max-w-[520px] flex-col overflow-hidden rounded-t-3xl bg-carbon-canvas md:mb-0 md:max-h-[calc(100dvh-2.5rem)] md:rounded-3xl"><div className="flex-1 overflow-y-auto p-6 md:p-8"><div className="flex items-center justify-between"><h3 className="text-[30px]" style={{ fontFamily: "var(--font-cormorant)" }}>Registrar venta</h3><button type="button" onClick={() => setSaleProduct(null)} className="min-h-11 min-w-11 rounded-full border border-white/15 text-xl text-smoke" aria-label="Cerrar">×</button></div><p className="mt-5 text-white">{saleProduct.name}</p><label className="mt-5 block text-[12px] uppercase tracking-[0.12em] text-iron-gray">Precio de venta<input className="admin-input mt-2 w-full text-2xl" inputMode="numeric" value={salePrice} onChange={(event) => setSalePrice(event.target.value.replace(/\D/g, ""))} required /></label><label className="mt-4 block text-[12px] uppercase tracking-[0.12em] text-iron-gray">Método de pago<select className="admin-input mt-2 w-full" value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as PaymentMethod)}><option value="efectivo">Efectivo</option><option value="SINPE">SINPE</option><option value="otro">Otro</option></select></label><label className="mt-5 flex min-h-11 items-center gap-3 text-[14px] text-smoke"><input type="checkbox" checked={createIncome} onChange={(event) => setCreateIncome(event.target.checked)} className="h-5 w-5" />Registrar ingreso en Finanzas</label></div><div className="sticky bottom-0 grid grid-cols-1 gap-2 border-t border-white/10 bg-carbon-canvas p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:grid-cols-2 md:px-8"><button type="button" onClick={() => setSaleProduct(null)} className="order-2 min-h-11 rounded-full border border-white/15 text-[14px] text-smoke md:order-1">Cancelar</button><button type="submit" disabled={loading === "sale" || !Number.isInteger(Number(salePrice)) || Number(salePrice) <= 0} className="order-1 min-h-11 rounded-full bg-white text-[14px] text-black disabled:opacity-50 md:order-2">{loading === "sale" ? "Registrando..." : "Confirmar venta"}</button></div></form></div>}
    </section>
  );
}
