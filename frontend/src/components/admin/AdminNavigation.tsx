'use client';

export type AdminSection = "products" | "inventory" | "finance" | "upcoming" | "more";

const sections: Array<{ id: AdminSection; label: string; shortLabel: string }> = [
  { id: "products", label: "Productos", shortLabel: "Productos" },
  { id: "inventory", label: "Inventario", shortLabel: "Inventario" },
  { id: "finance", label: "Finanzas", shortLabel: "Finanzas" },
  { id: "upcoming", label: "Próximamente", shortLabel: "Próximamente" },
  { id: "more", label: "Más", shortLabel: "Más" },
];

function SectionIcon({ section }: { section: AdminSection }) {
  if (section === "products") return <span aria-hidden="true">▦</span>;
  if (section === "inventory") return <span aria-hidden="true">▤</span>;
  if (section === "finance") return <span aria-hidden="true">₡</span>;
  if (section === "upcoming") return <span aria-hidden="true">◷</span>;
  return <span aria-hidden="true">•••</span>;
}

export default function AdminNavigation({ activeSection, onChange }: { activeSection: AdminSection; onChange: (section: AdminSection) => void }) {
  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-white/10 bg-carbon-canvas/95 px-4 py-8 backdrop-blur-xl md:block">
        <div className="mb-10 px-3">
          <p className="text-[11px] uppercase tracking-[0.22em] text-gold-accent">Administración</p>
          <p className="mt-2 text-[24px] text-white" style={{ fontFamily: "var(--font-cormorant)" }}>Maria&apos;s Clothing</p>
        </div>
        <nav aria-label="Navegación administrativa" className="space-y-2">
          {sections.map((section) => (
            <button
              key={section.id}
              type="button"
              onClick={() => onChange(section.id)}
              className={`flex min-h-12 w-full items-center gap-3 rounded-2xl px-4 text-left text-[14px] transition-colors ${activeSection === section.id ? "bg-white text-black" : "text-smoke hover:bg-white/[0.06] hover:text-white"}`}
            >
              <span className="flex w-5 justify-center text-[17px]"> <SectionIcon section={section.id} /> </span>
              {section.label}
            </button>
          ))}
        </nav>
      </aside>

      <nav aria-label="Navegación administrativa móvil" className="fixed bottom-0 left-0 right-0 z-50 border-t border-white/10 bg-carbon-canvas/95 px-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur-xl md:hidden">
        <div className="grid grid-cols-5 gap-1">
          {sections.map((section) => (
            <button
              key={section.id}
              type="button"
              onClick={() => onChange(section.id)}
              className={`flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[10px] transition-colors ${activeSection === section.id ? "bg-gold-accent/15 text-gold-accent" : "text-iron-gray hover:text-white"}`}
            >
              <span className="text-[16px] leading-none"><SectionIcon section={section.id} /></span>
              <span className="max-w-full truncate">{section.shortLabel}</span>
            </button>
          ))}
        </div>
      </nav>
    </>
  );
}
