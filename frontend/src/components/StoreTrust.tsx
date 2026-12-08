import { storeInfo } from "@/lib/storeInfo";

function TrustIcon({ type }: { type: "delivery" | "payment" | "reserve" | "returns" }) {
  const paths = {
    delivery: <><path d="M4 7h11v10H4z" /><path d="M15 10h3l3 3v4h-6zM8 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm10 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" /></>,
    payment: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18M7 15h4" /></>,
    reserve: <><circle cx="12" cy="12" r="8" /><path d="M12 8v5l3 2" /></>,
    returns: <><path d="M8 8H4v4M4 12a8 8 0 1 0 2-5" /><path d="M16 16h4v-4" /></>,
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0 text-gold-accent">{paths[type]}</svg>;
}

export default function StoreTrust({ compact = false }: { compact?: boolean }) {
  return (
    <section className={`bg-carbon-canvas px-6 ${compact ? "py-12" : "py-16 md:py-20"}`} aria-labelledby="store-trust-title">
      <div className="mx-auto max-w-[1200px]">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-gold-accent">Información</p>
            <h2 id="store-trust-title" className="mt-2 text-[32px] tracking-[-1px] text-white" style={{ fontFamily: "var(--font-cormorant)" }}>Entregas y pagos</h2>
          </div>
          <a href={storeInfo.instagramUrl} target="_blank" rel="noopener noreferrer" className="min-h-11 rounded-full border border-white/15 px-4 py-3 text-[12px] text-white transition-colors hover:border-gold-accent hover:text-gold-accent">Ver Instagram</a>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4"><TrustIcon type="delivery" /><div><p className="text-[13px] text-white">{storeInfo.freeDelivery}</p><p className="mt-1 text-[11px] leading-relaxed text-iron-gray">{storeInfo.otherDelivery}</p></div></div>
          <div className="flex gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4"><TrustIcon type="payment" /><div><p className="text-[13px] text-white">Pago por {storeInfo.paymentMethods}</p></div></div>
          <div className="flex gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4"><TrustIcon type="reserve" /><div><p className="text-[13px] text-white">Reservas</p><p className="mt-1 text-[11px] leading-relaxed text-iron-gray">{storeInfo.reservations}</p></div></div>
          <div className="flex gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4"><TrustIcon type="returns" /><div><p className="text-[13px] text-white">Cambios o devoluciones</p><p className="mt-1 text-[11px] leading-relaxed text-iron-gray">{storeInfo.returns}</p></div></div>
        </div>
      </div>
    </section>
  );
}
