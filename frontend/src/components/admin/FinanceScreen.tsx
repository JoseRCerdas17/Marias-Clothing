'use client';

import { FormEvent, useEffect, useMemo, useState } from "react";
import { formatPrice } from "@/lib/format";

type TransactionType = "ingreso" | "gasto";
type PaymentMethod = "efectivo" | "SINPE" | "otro";
type Period = "hoy" | "semana" | "mes" | "rango";

interface Transaction {
  id: number;
  type: TransactionType;
  amount: number;
  category: string;
  description: string | null;
  date: string;
  payment_method: PaymentMethod;
  product_id: number | null;
  reservation_id: number | null;
  created_at: string;
  updated_at: string;
}

interface FinanceSummary {
  total_income: number;
  total_expenses: number;
  balance: number;
  withdrawals_total: number;
  store_expenses_total: number;
  profit_before_withdrawals: number;
  capital_contributions_total: number;
  sales_income_total: number;
  breakdown: Array<{ category: string; type: TransactionType; total: number }>;
}

interface FormState {
  type: TransactionType;
  amount: string;
  category: string;
  description: string;
  date: string;
  payment_method: PaymentMethod;
}

const incomeCategories = ["Venta", "Abono de apartado", "Saldo de apartado", "Aporte de capital", "Envío cobrado", "Otro"];
const expenseCategories = ["Compra de mercadería", "Envío/transporte", "Empaque", "Publicidad", "Devolución de abono", "Salario / retiro", "Otro"];

function costaRicaDate() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica" }).format(new Date());
}

function periodRange(period: Period, customFrom: string, customTo: string) {
  if (period === "rango") return { from: customFrom, to: customTo };
  const today = new Date(`${costaRicaDate()}T12:00:00-06:00`);
  const format = (date: Date) => date.toISOString().slice(0, 10);
  if (period === "hoy") return { from: costaRicaDate(), to: costaRicaDate() };
  if (period === "mes") return { from: `${costaRicaDate().slice(0, 7)}-01`, to: costaRicaDate() };
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  return { from: format(monday), to: costaRicaDate() };
}

function emptyForm(): FormState {
  return { type: "ingreso", amount: "", category: incomeCategories[0], description: "", date: costaRicaDate(), payment_method: "SINPE" };
}

export default function FinanceScreen({ apiUrl, token, onUnauthorized }: { apiUrl: string; token: string; onUnauthorized: () => void }) {
  const [period, setPeriod] = useState<Period>("mes");
  const [customFrom, setCustomFrom] = useState(costaRicaDate());
  const [customTo, setCustomTo] = useState(costaRicaDate());
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const range = useMemo(() => periodRange(period, customFrom, customTo), [customFrom, customTo, period]);
  const categories = form.type === "ingreso" ? incomeCategories : expenseCategories;
  const amountIsValid = Number.isInteger(Number(form.amount)) && Number(form.amount) > 0;

  async function request<T>(path: string, options: RequestInit = {}) {
    const response = await fetch(`${apiUrl}${path}`, {
      ...options,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...options.headers },
    });
    const data = await response.json().catch(() => null);
    if (response.status === 401) {
      onUnauthorized();
      throw new Error("La sesión administrativa ya no es válida");
    }
    if (!response.ok) throw new Error(data?.detail || "No se pudo completar la solicitud");
    return data as T;
  }

  async function loadFinance() {
    setLoading("load");
    setError(null);
    try {
      const params = new URLSearchParams();
      if (range.from) params.set("from", range.from);
      if (range.to) params.set("to", range.to);
      const summaryPeriod = period === "rango" ? "" : `period=${period}`;
      const [summaryData, transactionsData] = await Promise.all([
        request<FinanceSummary>(`/admin/finance/summary?${summaryPeriod || params.toString()}`),
        request<{ items: Transaction[] }>(`/admin/transactions?${params.toString()}&page_size=50`),
      ]);
      setSummary(summaryData);
      setTransactions(transactionsData.items);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "No se pudo cargar Finanzas");
    } finally {
      setLoading(null);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => void loadFinance(), 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, customFrom, customTo]);

  function changeType(type: TransactionType) {
    setForm((current) => ({ ...current, type, category: type === "ingreso" ? incomeCategories[0] : expenseCategories[0] }));
  }

  function editTransaction(transaction: Transaction) {
    setEditingId(transaction.id);
    setForm({ type: transaction.type, amount: String(transaction.amount), category: transaction.category, description: transaction.description || "", date: transaction.date, payment_method: transaction.payment_method });
    setShowForm(true);
  }

  async function saveTransaction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = Number(form.amount);
    if (!Number.isInteger(amount) || amount <= 0) {
      setError("El monto debe ser un entero mayor que 0");
      return;
    }
    setLoading("save");
    setError(null);
    try {
      const payload = { ...form, amount, description: form.description.trim() || null };
      await request<Transaction>(editingId ? `/admin/transactions/${editingId}` : "/admin/transactions", { method: editingId ? "PATCH" : "POST", body: JSON.stringify(payload) });
      setForm(emptyForm());
      setEditingId(null);
      setShowForm(false);
      await loadFinance();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "No se pudo guardar la transacción");
      setLoading(null);
    }
  }

  async function deleteTransaction(transaction: Transaction) {
    if (!window.confirm("¿Eliminar esta transacción? Esta acción no se puede deshacer.")) return;
    setLoading(`delete-${transaction.id}`);
    setError(null);
    try {
      await request(`/admin/transactions/${transaction.id}`, { method: "DELETE" });
      await loadFinance();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "No se pudo eliminar la transacción");
      setLoading(null);
    }
  }

  const maxBreakdown = Math.max(...(summary?.breakdown.map((item) => item.total) || [1]));
  const profitBeforeWithdrawals = summary?.profit_before_withdrawals ?? 0;
  const capitalContributions = summary?.capital_contributions_total ?? 0;
  const balance = summary?.balance ?? 0;

  return (
    <section className="space-y-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-accent-dark">Control financiero</p>
          <h2 className="mt-2 text-[38px] tracking-[-1.16px]" style={{ fontFamily: "var(--font-cormorant)" }}>Finanzas</h2>
        </div>
        <button type="button" onClick={() => void loadFinance()} disabled={loading !== null} className="min-h-11 rounded-full border border-line px-5 py-3 text-[13px] text-smoke hover:border-accent-dark/50 hover:text-accent-dark disabled:opacity-50">{loading === "load" ? "Cargando..." : "Actualizar"}</button>
      </header>

      <div className="flex flex-wrap gap-2">
        {(["hoy", "semana", "mes", "rango"] as Period[]).map((item) => <button key={item} type="button" onClick={() => setPeriod(item)} className={`min-h-11 rounded-full px-5 py-3 text-[13px] capitalize ${period === item ? "bg-accent text-ink" : "border border-line text-smoke hover:border-accent-dark/50 hover:text-accent-dark"}`}>{item === "rango" ? "Rango" : item}</button>)}
      </div>
      {period === "rango" && <div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><label className="text-[12px] text-iron-gray">Desde<input className="admin-input mt-2 w-full" type="date" value={customFrom} onChange={(event) => setCustomFrom(event.target.value)} /></label><label className="text-[12px] text-iron-gray">Hasta<input className="admin-input mt-2 w-full" type="date" value={customTo} onChange={(event) => setCustomTo(event.target.value)} /></label></div>}

      {error && <div className="rounded-2xl border border-red-500/50 bg-red-400/5 px-5 py-4 text-[14px] text-red-700">{error}</div>}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="glass rounded-2xl p-5"><p className="text-[11px] uppercase tracking-[0.15em] text-iron-gray">Ingresos totales</p><p className="mt-2 text-[26px] text-emerald-700">{formatPrice(summary?.total_income || 0)}</p></div>
        <div className="glass rounded-2xl p-5"><p className="text-[11px] uppercase tracking-[0.15em] text-iron-gray">Gastos totales</p><p className="mt-2 text-[26px] text-red-700">{formatPrice(summary?.total_expenses || 0)}</p></div>
        <div className="glass rounded-2xl p-5"><p className="text-[11px] uppercase tracking-[0.15em] text-iron-gray">Balance</p><p className="mt-2 text-[26px] text-accent-dark">{formatPrice(summary?.balance || 0)}</p></div>
      </div>

      <div className="glass rounded-2xl p-5">
        <h3 className="text-[25px]" style={{ fontFamily: "var(--font-cormorant)" }}>Resumen del periodo</h3>
        <div className="mt-2 space-y-1">
          <div className="flex min-h-11 items-center justify-between gap-3 text-[14px]"><span className="text-smoke">Ingresos por ventas</span><span className="shrink-0 text-ink">{formatPrice(summary?.sales_income_total || 0)}</span></div>
          <div className="flex min-h-11 items-center justify-between gap-3 text-[14px]"><span className="text-smoke">Gastos de la tienda (sin retiros)</span><span className="shrink-0 text-ink">{formatPrice(summary?.store_expenses_total || 0)}</span></div>
          <div className="flex min-h-11 items-center justify-between gap-3 rounded-xl bg-accent/15 px-3 text-[14px]"><span className="font-semibold text-ink">Ganancia antes de retiros</span><span className={`shrink-0 font-semibold ${profitBeforeWithdrawals < 0 ? "text-red-700" : "text-accent-dark"}`}>{formatPrice(profitBeforeWithdrawals)}</span></div>
          <div className="flex min-h-11 items-center justify-between gap-3 text-[14px]"><span className="text-smoke">Salario / retiro</span><span className="shrink-0 text-ink">{formatPrice(summary?.withdrawals_total || 0)}</span></div>
          {capitalContributions > 0 && <div className="flex min-h-11 items-center justify-between gap-3 text-[14px]"><span className="text-smoke">Aporte de capital</span><span className="shrink-0 text-ink">{formatPrice(capitalContributions)}</span></div>}
          <div className="flex min-h-11 items-center justify-between gap-3 text-[14px]"><span className="text-smoke">Balance (lo que queda en caja)</span><span className={`shrink-0 font-semibold ${balance < 0 ? "text-red-700" : "text-ink"}`}>{formatPrice(balance)}</span></div>
        </div>
        <p className="mt-3 text-[12px] text-iron-gray">Balance = ventas - gastos de la tienda - retiros + aportes</p>
      </div>

      <div className="glass rounded-3xl p-5 md:p-7">
        <h3 className="text-[25px]" style={{ fontFamily: "var(--font-cormorant)" }}>Desglose por categoría</h3>
        <div className="mt-5 space-y-4">{summary?.breakdown.length ? summary.breakdown.map((item) => <div key={`${item.type}-${item.category}`}><div className="mb-1 flex justify-between gap-3 text-[13px]"><span className="text-smoke">{item.category} · {item.type}</span><span className="text-ink">{formatPrice(item.total)}</span></div><div className="h-2 rounded-full bg-line/10"><div className={`h-2 rounded-full ${item.type === "ingreso" ? "bg-emerald-600" : "bg-red-500"}`} style={{ width: `${Math.max(5, (item.total / maxBreakdown) * 100)}%` }} /></div></div>) : <p className="text-[14px] text-iron-gray">No hay movimientos en este periodo.</p>}</div>
      </div>

      <div className="glass rounded-3xl p-5 md:p-7">
        <div className="flex items-center justify-between gap-3"><h3 className="text-[25px]" style={{ fontFamily: "var(--font-cormorant)" }}>Movimientos recientes</h3><button type="button" onClick={() => { setForm(emptyForm()); setEditingId(null); setShowForm(true); }} className="hidden min-h-11 rounded-full bg-accent px-5 py-3 text-[13px] text-ink hover:bg-gold-accent hover:text-ink md:block">Agregar movimiento</button></div>
         <div className="mt-5 space-y-3 md:hidden">{transactions.length ? transactions.map((transaction) => <article key={transaction.id} className="rounded-2xl border border-line bg-surface/70 p-4"><div className="flex justify-between gap-3"><div><p className="text-ink">{transaction.category}</p><p className="mt-1 text-[12px] text-iron-gray">{transaction.date} · {transaction.payment_method}</p></div><p className={transaction.type === "ingreso" ? "text-emerald-700" : "text-red-700"}>{transaction.type === "ingreso" ? "+" : "-"}{formatPrice(transaction.amount)}</p></div>{transaction.reservation_id && <p className="mt-2 text-[12px] text-amber-800">Vinculada al apartado #{transaction.reservation_id}</p>}{transaction.description && <p className="mt-3 text-[13px] text-smoke">{transaction.description}</p>}<div className="mt-3 flex gap-2"><button type="button" onClick={() => editTransaction(transaction)} disabled={Boolean(transaction.reservation_id)} className="min-h-11 rounded-full border border-line px-4 text-[12px] text-smoke disabled:opacity-40">Editar</button><button type="button" onClick={() => void deleteTransaction(transaction)} disabled={Boolean(transaction.reservation_id) || loading === `delete-${transaction.id}`} className="min-h-11 rounded-full border border-red-500/30 px-4 text-[12px] text-red-700 disabled:opacity-50">{transaction.reservation_id ? "Usar Cancelar apartado" : loading === `delete-${transaction.id}` ? "Eliminando..." : "Eliminar"}</button></div></article>) : <p className="py-8 text-center text-[14px] text-iron-gray">No hay movimientos en este periodo.</p>}</div>
         <div className="mt-5 hidden overflow-x-auto md:block"><table className="w-full text-left text-[13px]"><thead className="text-iron-gray"><tr><th className="pb-3">Fecha</th><th className="pb-3">Tipo</th><th className="pb-3">Categoría</th><th className="pb-3">Método</th><th className="pb-3 text-right">Monto</th><th className="pb-3 text-right">Acciones</th></tr></thead><tbody>{transactions.map((transaction) => <tr key={transaction.id} className="border-t border-line"><td className="py-4 text-smoke">{transaction.date}</td><td className="py-4">{transaction.type}</td><td className="py-4 text-ink">{transaction.category}{transaction.reservation_id && <span className="ml-2 text-xs text-amber-800">Apartado #{transaction.reservation_id}</span>}</td><td className="py-4 text-smoke">{transaction.payment_method}</td><td className={`py-4 text-right ${transaction.type === "ingreso" ? "text-emerald-700" : "text-red-700"}`}>{transaction.type === "ingreso" ? "+" : "-"}{formatPrice(transaction.amount)}</td><td className="py-4 text-right">{transaction.reservation_id ? <span className="text-xs text-amber-800">Usar Cancelar apartado</span> : <><button type="button" onClick={() => editTransaction(transaction)} className="mr-3 text-smoke hover:text-ink">Editar</button><button type="button" onClick={() => void deleteTransaction(transaction)} className="text-red-700 hover:text-red-800">Eliminar</button></>}</td></tr>)}</tbody></table></div>
      </div>

      {!showForm && <button type="button" aria-label="Agregar movimiento" onClick={() => { setForm(emptyForm()); setEditingId(null); setShowForm(true); }} className="fixed bottom-24 right-5 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-gold-accent text-2xl text-ink shadow-[0_12px_40px_rgba(168,50,111,0.35)] md:hidden">+</button>}

      {showForm && <div className="fixed inset-0 z-[100] flex items-end justify-center bg-ink/75 p-0 backdrop-blur-sm md:items-center md:p-5"><form onSubmit={saveTransaction} className="mb-[calc(4.5rem+env(safe-area-inset-bottom))] flex max-h-[calc(100dvh-5.5rem-env(safe-area-inset-bottom))] w-full max-w-[560px] flex-col overflow-hidden rounded-t-3xl bg-carbon-canvas md:mb-0 md:max-h-[calc(100dvh-2.5rem)] md:rounded-3xl"><div className="flex-1 overflow-y-auto p-6 md:p-8"><div className="flex items-center justify-between"><h3 className="text-[30px]" style={{ fontFamily: "var(--font-cormorant)" }}>{editingId ? "Editar movimiento" : "Nuevo movimiento"}</h3><button type="button" onClick={() => setShowForm(false)} className="min-h-11 min-w-11 rounded-full border border-line text-xl text-smoke" aria-label="Cerrar">×</button></div><div className="mt-6 space-y-4"><div className="grid grid-cols-2 gap-2"><button type="button" onClick={() => changeType("ingreso")} className={`min-h-12 rounded-xl ${form.type === "ingreso" ? "bg-emerald-600 text-ink" : "border border-line text-smoke"}`}>Ingreso</button><button type="button" onClick={() => changeType("gasto")} className={`min-h-12 rounded-xl ${form.type === "gasto" ? "bg-red-500 text-ink" : "border border-line text-smoke"}`}>Gasto</button></div><label className="block text-[12px] uppercase tracking-[0.12em] text-iron-gray">Monto<input autoFocus inputMode="numeric" pattern="[0-9]*" className="admin-input mt-2 w-full text-3xl" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value.replace(/\D/g, "") })} placeholder="₡0" required /></label><div><p className="mb-2 text-[12px] uppercase tracking-[0.12em] text-iron-gray">Categoría</p><div className="flex flex-wrap gap-2">{categories.map((category) => <button type="button" key={category} onClick={() => setForm({ ...form, category })} className={`min-h-11 rounded-full px-4 text-[12px] ${form.category === category ? "bg-accent text-ink" : "border border-line text-smoke"}`}>{category}</button>)}</div></div><label className="block text-[12px] uppercase tracking-[0.12em] text-iron-gray">Método de pago<select className="admin-input mt-2 w-full" value={form.payment_method} onChange={(event) => setForm({ ...form, payment_method: event.target.value as PaymentMethod })}><option value="efectivo">Efectivo</option><option value="SINPE">SINPE</option><option value="otro">Otro</option></select></label><label className="block text-[12px] uppercase tracking-[0.12em] text-iron-gray">Fecha<input className="admin-input mt-2 w-full" type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} required /></label><label className="block text-[12px] uppercase tracking-[0.12em] text-iron-gray">Descripción<textarea className="admin-input mt-2 min-h-20 w-full" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label></div></div><div className="sticky bottom-0 grid grid-cols-1 gap-2 border-t border-line bg-carbon-canvas p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:grid-cols-2 md:px-8"><button type="button" onClick={() => setShowForm(false)} className="order-2 min-h-11 w-full rounded-full border border-line px-6 py-3 text-[14px] text-smoke hover:border-accent-dark/50 hover:text-accent-dark md:order-1">Cancelar</button><button type="submit" disabled={loading === "save" || !amountIsValid} className="order-1 min-h-11 w-full rounded-full bg-accent px-6 py-3 text-[14px] font-medium text-ink hover:bg-gold-accent hover:text-ink disabled:cursor-not-allowed disabled:opacity-50 md:order-2">{loading === "save" ? "Guardando..." : "Guardar movimiento"}</button></div></form></div>}
    </section>
  );
}
