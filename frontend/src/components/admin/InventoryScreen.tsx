'use client';

import { FormEvent, useMemo, useState } from "react";
import ProductImage from "@/components/ProductImage";
import { formatPrice } from "@/lib/format";

export interface AdminProduct {
  id: number;
  name: string;
  price: number;
  images: string[];
  category_name: string | null;
  is_sold: boolean;
  is_reserved: boolean;
  is_active: boolean;
  stock_quantity: number;
  cost_price: number | null;
  reservation_id: number | null;
  reservation_deposit: number | null;
  reservation_remaining: number | null;
  reservation_customer_name: string | null;
  reservation_note: string | null;
  reservation_hold_until: string | null;
}

type Filter = "all" | "available" | "reserved" | "sold";
type PaymentMethod = "efectivo" | "SINPE" | "otro";
type ReservationMode = "create" | "complete" | "cancel";

function imageSrc(image: string | undefined, apiUrl: string) {
  if (!image) return "";
  return image.startsWith("/product-images/") ? `${apiUrl}${image}` : image;
}

function isPast(date: string | null) {
  return Boolean(date && new Date(`${date}T23:59:59-06:00`) < new Date());
}

export default function InventoryScreen({ products, apiUrl, token, onReload, onUnauthorized }: { products: AdminProduct[]; apiUrl: string; token: string; onReload: () => Promise<void>; onUnauthorized: () => void }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [costDrafts, setCostDrafts] = useState<Record<number, string>>({});
  const [saleProduct, setSaleProduct] = useState<AdminProduct | null>(null);
  const [reservationProduct, setReservationProduct] = useState<AdminProduct | null>(null);
  const [reservationMode, setReservationMode] = useState<ReservationMode>("create");
  const [deposit, setDeposit] = useState("");
  const [totalPrice, setTotalPrice] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("SINPE");
  const [customerName, setCustomerName] = useState("");
  const [note, setNote] = useState("");
  const [holdUntil, setHoldUntil] = useState("");
  const [depositAction, setDepositAction] = useState<"conservar" | "devolver" | "">("");
  const [salePrice, setSalePrice] = useState("");
  const [createIncome, setCreateIncome] = useState(true);
  const [loading, setLoading] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeProducts = products.filter((product) => product.is_active);
  const visibleProducts = useMemo(() => activeProducts.filter((product) => {
    const matchesFilter = filter === "all" || (filter === "available" ? !product.is_sold && !product.is_reserved : filter === "reserved" ? product.is_reserved : product.is_sold);
    return matchesFilter && product.name.toLowerCase().includes(search.toLowerCase().trim());
  }), [activeProducts, filter, search]);
  const availableProducts = activeProducts.filter((product) => !product.is_sold && !product.is_reserved);
  const reservedProducts = activeProducts.filter((product) => product.is_reserved);
  const availableCount = availableProducts.length;
  const costValue = availableProducts.reduce((total, product) => total + (product.cost_price || 0), 0);
  const potentialValue = availableProducts.reduce((total, product) => total + Math.round(product.price), 0);

  async function request<T>(path: string, options: RequestInit = {}) {
    const response = await fetch(`${apiUrl}${path}`, { ...options, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...options.headers } });
    const data = await response.json().catch(() => null);
    if (response.status === 401) { onUnauthorized(); throw new Error("La sesión administrativa ya no es válida"); }
    if (!response.ok) throw new Error(data?.detail || "No se pudo completar la solicitud");
    return data as T;
  }

  async function saveCost(product: AdminProduct) {
    const value = costDrafts[product.id] ?? (product.cost_price === null ? "" : String(product.cost_price));
    if (value !== "" && (!Number.isInteger(Number(value)) || Number(value) < 0)) { setError("El costo debe ser un entero mayor o igual que 0"); return; }
    setLoading(`cost-${product.id}`); setError(null);
    try { await request(`/admin/inventory/${product.id}`, { method: "PATCH", body: JSON.stringify({ cost_price: value === "" ? null : Number(value) }) }); await onReload(); setNotice("Costo actualizado correctamente"); }
    catch (e) { setError(e instanceof Error ? e.message : "No se pudo actualizar el costo"); } finally { setLoading(null); }
  }

  async function makeAvailable(product: AdminProduct) {
    setLoading(`available-${product.id}`); setError(null);
    try { await request(`/admin/inventory/${product.id}`, { method: "PATCH", body: JSON.stringify({ is_sold: false }) }); await onReload(); setNotice("Producto disponible"); }
    catch (e) { setError(e instanceof Error ? e.message : "No se pudo marcar el producto como disponible"); } finally { setLoading(null); }
  }

  function openSale(product: AdminProduct) { setSaleProduct(product); setSalePrice(String(Math.round(product.price))); setPaymentMethod("SINPE"); setCreateIncome(true); setError(null); }

  function openReservation(product: AdminProduct) {
    setReservationProduct(product); setReservationMode("create"); setDeposit(""); setTotalPrice(String(Math.round(product.price))); setPaymentMethod("SINPE"); setCustomerName(""); setNote(""); setHoldUntil(""); setCreateIncome(true); setDepositAction(""); setError(null);
  }

  function openComplete(product: AdminProduct) {
    setReservationProduct(product); setReservationMode("complete"); setDeposit(String(product.reservation_remaining || 0)); setTotalPrice(String(product.price)); setPaymentMethod("SINPE"); setCreateIncome(true); setError(null);
  }

  function openCancel(product: AdminProduct) { setReservationProduct(product); setReservationMode("cancel"); setDepositAction(""); setError(null); }

  async function registerSale(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!saleProduct) return;
    const price = Number(salePrice);
    if (!Number.isInteger(price) || price <= 0) { setError("El precio de venta debe ser un entero mayor que 0"); return; }
    setLoading("sale"); setError(null);
    try { await request(`/admin/inventory/${saleProduct.id}/sale`, { method: "POST", body: JSON.stringify({ sale_price: price, payment_method: paymentMethod, create_income: createIncome }) }); setSaleProduct(null); await onReload(); setNotice("Venta registrada correctamente"); }
    catch (e) { setError(e instanceof Error ? e.message : "No se pudo registrar la venta"); } finally { setLoading(null); }
  }

  async function submitReservation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!reservationProduct) return;
    setError(null);
    if (reservationMode === "cancel") {
      if (!depositAction) { setError("Selecciona qué ocurrirá con el abono"); return; }
      setLoading("cancel");
      try { await request(`/admin/reservations/${reservationProduct.reservation_id}/cancel`, { method: "POST", body: JSON.stringify({ deposit_action: depositAction }) }); setReservationProduct(null); await onReload(); setNotice("Apartado cancelado correctamente"); }
      catch (e) { setError(e instanceof Error ? e.message : "No se pudo cancelar el apartado"); } finally { setLoading(null); }
      return;
    }
    const total = Number(totalPrice); const amount = Number(deposit);
    if (!Number.isInteger(total) || total <= 0) { setError("El precio acordado debe ser un entero mayor que 0"); return; }
    if (reservationMode === "create" && (!Number.isInteger(amount) || amount <= 0 || amount >= total)) { setError("El abono debe ser menor al precio. Si ya pagó todo, usa Registrar venta."); return; }
    if (reservationMode === "complete" && (!Number.isInteger(amount) || amount <= 0)) { setError("El saldo debe ser un entero mayor que 0"); return; }
    setLoading(reservationMode);
    try {
      const path = reservationMode === "create" ? "/admin/reservations" : `/admin/reservations/${reservationProduct.reservation_id}/complete`;
      const body = reservationMode === "create" ? { product_id: reservationProduct.id, deposit_amount: amount, total_price: total, payment_method: paymentMethod, customer_name: customerName.trim() || null, note: note.trim() || null, hold_until: holdUntil || null, create_income: createIncome } : { amount, payment_method: paymentMethod, create_income: createIncome };
      await request(path, { method: "POST", body: JSON.stringify(body) }); setReservationProduct(null); await onReload(); setNotice(reservationMode === "create" ? "Apartado creado correctamente" : "Pago completado y producto vendido");
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo guardar el apartado"); } finally { setLoading(null); }
  }

  const statusLabel = (product: AdminProduct) => product.is_reserved ? "Apartada" : product.is_sold ? "Vendida" : "Disponible";

  return <section className="space-y-6">
    <header><p className="text-[11px] uppercase tracking-[0.2em] text-gold-accent">Control de prendas</p><h2 className="mt-2 text-[38px] tracking-[-1.16px]" style={{ fontFamily: "var(--font-cormorant)" }}>Inventario</h2></header>
    {notice && <div className="rounded-2xl border border-gold-accent/50 bg-gold-accent/5 px-5 py-4 text-[14px] text-gold-accent">{notice}</div>}
    {error && <div className="rounded-2xl border border-red-400/50 bg-red-400/5 px-5 py-4 text-[14px] text-red-300">{error}</div>}
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-4"><div className="glass rounded-2xl p-5"><p className="text-[11px] uppercase tracking-[0.15em] text-iron-gray">Disponibles</p><p className="mt-2 text-[26px] text-white">{availableCount}</p></div><div className="glass rounded-2xl p-5"><p className="text-[11px] uppercase tracking-[0.15em] text-iron-gray">Apartadas</p><p className="mt-2 text-[26px] text-amber-300">{reservedProducts.length}</p></div><div className="glass rounded-2xl p-5"><p className="text-[11px] uppercase tracking-[0.15em] text-iron-gray">Valor al costo</p><p className="mt-2 text-[26px] text-gold-accent">{formatPrice(costValue)}</p></div><div className="glass rounded-2xl p-5"><p className="text-[11px] uppercase tracking-[0.15em] text-iron-gray">Valor potencial</p><p className="mt-2 text-[26px] text-gold-accent">{formatPrice(potentialValue)}</p></div></div>
    <div className="flex flex-col gap-3 sm:flex-row"><input className="admin-input min-h-11 flex-1" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar producto" /><div className="flex flex-wrap gap-2">{(["all", "available", "reserved", "sold"] as Filter[]).map((item) => <button key={item} type="button" onClick={() => setFilter(item)} className={`min-h-11 whitespace-nowrap rounded-full px-4 text-[12px] ${filter === item ? "bg-white text-black" : "border border-white/15 text-smoke"}`}>{item === "all" ? "Todos" : item === "available" ? "Disponibles" : item === "reserved" ? "Apartadas" : "Vendidas"}</button>)}</div></div>
    <div className="grid gap-4">{visibleProducts.map((product) => <article key={product.id} className="glass rounded-2xl p-4"><div className="flex gap-4"><div className="relative h-28 w-20 shrink-0 overflow-hidden rounded-xl bg-white/5"><ProductImage src={imageSrc(product.images[0], apiUrl) || null} alt={product.name} className={`object-cover ${product.is_reserved ? "opacity-65" : ""}`} /></div><div className="min-w-0 flex-1"><h3 className="truncate text-white">{product.name}</h3><p className="mt-1 text-[13px] text-smoke">{statusLabel(product)} · Venta: {formatPrice(Math.round(product.price))}</p>{product.is_reserved ? <div className="mt-2 space-y-1 text-[12px] text-amber-200"><p>Abono: {formatPrice(product.reservation_deposit || 0)} · Saldo: {formatPrice(product.reservation_remaining || 0)}</p>{product.reservation_customer_name && <p>Cliente: {product.reservation_customer_name}</p>}{product.reservation_hold_until && <p>{isPast(product.reservation_hold_until) ? "Vencida" : `Apartada hasta ${product.reservation_hold_until}`}</p>}</div> : <p className="text-[13px] text-iron-gray">Margen: {product.cost_price === null ? "—" : formatPrice(Math.round(product.price) - product.cost_price)}</p>}</div></div><div className="mt-4 grid gap-2 sm:grid-cols-2">{!product.is_sold && !product.is_reserved && <><button type="button" onClick={() => openReservation(product)} disabled={loading !== null} className="min-h-11 rounded-full bg-gold-accent px-4 text-[12px] text-black disabled:opacity-50">{loading === `reserve-${product.id}` ? "Apartando..." : "Apartar"}</button><button type="button" onClick={() => openSale(product)} disabled={loading !== null} className="min-h-11 rounded-full border border-white/15 px-4 text-[12px] text-smoke disabled:opacity-50">Registrar venta</button></>}{product.is_reserved && <><button type="button" onClick={() => openComplete(product)} disabled={loading !== null} className="min-h-11 rounded-full bg-gold-accent px-4 text-[12px] text-black disabled:opacity-50">Completar pago</button><button type="button" onClick={() => openCancel(product)} disabled={loading !== null} className="min-h-11 rounded-full border border-red-400/30 px-4 text-[12px] text-red-300 disabled:opacity-50">Cancelar apartado</button></>}{product.is_sold && <button type="button" onClick={() => void makeAvailable(product)} disabled={loading !== null} className="min-h-11 rounded-full border border-gold-accent/40 px-4 text-[12px] text-gold-accent disabled:opacity-50">{loading === `available-${product.id}` ? "Actualizando..." : "Marcar disponible"}</button>}<div className="flex gap-2"><input className="admin-input min-h-11 min-w-0 flex-1" inputMode="numeric" value={costDrafts[product.id] ?? (product.cost_price === null ? "" : String(product.cost_price))} onChange={(event) => setCostDrafts({ ...costDrafts, [product.id]: event.target.value.replace(/\D/g, "") })} placeholder="Costo" /><button type="button" onClick={() => void saveCost(product)} disabled={loading !== null} className="min-h-11 rounded-full border border-white/15 px-4 text-[12px] text-smoke disabled:opacity-50">Guardar</button></div></div></article>)}</div>
    {visibleProducts.length === 0 && <div className="glass rounded-2xl p-8 text-center text-[14px] text-iron-gray">No hay productos que coincidan.</div>}
    {saleProduct && <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm md:items-center md:p-5"><form onSubmit={registerSale} className="mb-[calc(4.5rem+env(safe-area-inset-bottom))] flex max-h-[calc(100dvh-5.5rem-env(safe-area-inset-bottom))] w-full max-w-[520px] flex-col overflow-hidden rounded-t-3xl bg-carbon-canvas md:mb-0 md:max-h-[calc(100dvh-2.5rem)] md:rounded-3xl"><div className="flex-1 overflow-y-auto p-6 md:p-8"><h3 className="text-[30px]" style={{ fontFamily: "var(--font-cormorant)" }}>Registrar venta</h3><p className="mt-5 text-white">{saleProduct.name}</p><label className="mt-5 block text-[12px] text-iron-gray">Precio de venta<input className="admin-input mt-2 w-full text-2xl" inputMode="numeric" value={salePrice} onChange={(event) => setSalePrice(event.target.value.replace(/\D/g, ""))} required /></label><label className="mt-4 block text-[12px] text-iron-gray">Método de pago<select className="admin-input mt-2 w-full" value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as PaymentMethod)}><option value="efectivo">Efectivo</option><option value="SINPE">SINPE</option><option value="otro">Otro</option></select></label><label className="mt-5 flex min-h-11 items-center gap-3 text-[14px] text-smoke"><input type="checkbox" checked={createIncome} onChange={(event) => setCreateIncome(event.target.checked)} className="h-5 w-5" />Registrar ingreso en Finanzas</label></div><div className="sticky bottom-0 grid grid-cols-2 gap-2 border-t border-white/10 bg-carbon-canvas p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"><button type="button" onClick={() => setSaleProduct(null)} className="min-h-11 rounded-full border border-white/15 text-smoke">Cancelar</button><button type="submit" disabled={loading === "sale"} className="min-h-11 rounded-full bg-gold-accent text-black">{loading === "sale" ? "Guardando..." : "Registrar venta"}</button></div></form></div>}
    {reservationProduct && <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm md:items-center md:p-5"><form onSubmit={submitReservation} className="mb-[calc(4.5rem+env(safe-area-inset-bottom))] flex max-h-[calc(100dvh-5.5rem-env(safe-area-inset-bottom))] w-full max-w-[560px] flex-col overflow-hidden rounded-t-3xl bg-carbon-canvas md:mb-0 md:max-h-[calc(100dvh-2.5rem)] md:rounded-3xl"><div className="flex-1 overflow-y-auto p-6 md:p-8"><h3 className="text-[30px]" style={{ fontFamily: "var(--font-cormorant)" }}>{reservationMode === "create" ? "Apartar producto" : reservationMode === "complete" ? "Completar pago" : "Cancelar apartado"}</h3><p className="mt-3 text-white">{reservationProduct.name}</p>{reservationMode === "cancel" ? <div className="mt-6 space-y-3"><p className="text-smoke">Debes elegir qué registrar con el abono de {formatPrice(reservationProduct.reservation_deposit || 0)}.</p><label className="flex min-h-11 items-center gap-3 rounded-xl border border-white/10 p-3 text-smoke"><input type="radio" name="deposit-action" checked={depositAction === "conservar"} onChange={() => setDepositAction("conservar")} />Me quedo con el abono</label><label className="flex min-h-11 items-center gap-3 rounded-xl border border-white/10 p-3 text-smoke"><input type="radio" name="deposit-action" checked={depositAction === "devolver"} onChange={() => setDepositAction("devolver")} />Devolver el abono</label><p className="text-xs text-iron-gray">{depositAction === "devolver" ? "Se registrará un gasto por la devolución y el abono original no se eliminará." : "El ingreso del abono permanecerá registrado."}</p></div> : <div className="mt-6 space-y-4">{reservationMode === "create" ? <><label className="block text-[12px] text-iron-gray">Precio total acordado<input className="admin-input mt-2 w-full text-2xl" inputMode="numeric" value={totalPrice} onChange={(event) => setTotalPrice(event.target.value.replace(/\D/g, ""))} required /></label><label className="block text-[12px] text-iron-gray">Abono<input className="admin-input mt-2 w-full text-2xl" inputMode="numeric" value={deposit} onChange={(event) => setDeposit(event.target.value.replace(/\D/g, ""))} required /><span className="mt-1 block text-xs text-gold-accent">Saldo pendiente: {formatPrice(Math.max(0, Number(totalPrice || 0) - Number(deposit || 0)))}</span></label><label className="block text-[12px] text-iron-gray">Cliente (opcional)<input className="admin-input mt-2 w-full" value={customerName} onChange={(event) => setCustomerName(event.target.value)} /></label><label className="block text-[12px] text-iron-gray">Nota (opcional)<textarea className="admin-input mt-2 w-full" value={note} onChange={(event) => setNote(event.target.value)} /></label><label className="block text-[12px] text-iron-gray">Apartada hasta (opcional)<input className="admin-input mt-2 w-full" type="date" value={holdUntil} onChange={(event) => setHoldUntil(event.target.value)} /></label></> : <label className="block text-[12px] text-iron-gray">Saldo a cobrar<input className="admin-input mt-2 w-full text-2xl" inputMode="numeric" value={deposit} onChange={(event) => setDeposit(event.target.value.replace(/\D/g, ""))} required /></label>}<label className="block text-[12px] text-iron-gray">Método de pago<select className="admin-input mt-2 w-full" value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as PaymentMethod)}><option value="efectivo">Efectivo</option><option value="SINPE">SINPE</option><option value="otro">Otro</option></select></label><label className="flex min-h-11 items-center gap-3 text-[14px] text-smoke"><input type="checkbox" checked={createIncome} onChange={(event) => setCreateIncome(event.target.checked)} className="h-5 w-5" />Registrar ingreso en Finanzas</label></div>}</div><div className="sticky bottom-0 grid grid-cols-2 gap-2 border-t border-white/10 bg-carbon-canvas p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"><button type="button" onClick={() => setReservationProduct(null)} className="min-h-11 rounded-full border border-white/15 text-smoke">Cerrar</button><button type="submit" disabled={loading !== null} className="min-h-11 rounded-full bg-gold-accent text-black">{loading ? "Guardando..." : reservationMode === "create" ? "Crear apartado" : reservationMode === "complete" ? "Completar pago" : "Confirmar cancelación"}</button></div></form></div>}
  </section>;
}
