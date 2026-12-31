import Link from "next/link";
import ProductImage from "@/components/ProductImage";
import { Product } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { buildWhatsAppLink } from "@/lib/contact";
import { cardImageUrl } from "@/lib/metadata";

export default function PublicProductCard({ product, showContact = true, loading = "lazy", siteOrigin }: { product: Product; showContact?: boolean; loading?: "lazy" | "eager"; siteOrigin?: string }) {
  return (
    <article className="group rounded-[17.6px] border border-line bg-transparent p-[26px] transition-colors hover:border-line">
      <Link href={`/products/${product.slug}`} className="block">
        <div className="relative mb-[18px] aspect-[3/4] overflow-hidden rounded-[12px] bg-line/60">
          <ProductImage src={cardImageUrl(product.images[0])} fallbackSrc={product.images[0] || null} alt={product.name} loading={loading} fetchPriority={loading === "eager" ? "high" : "auto"} className={`object-cover transition-transform duration-500 group-hover:scale-105 ${product.is_sold || product.is_reserved ? "grayscale opacity-65" : ""}`} />
          {(product.is_sold || product.is_reserved) && <span className={`absolute left-3 top-3 rounded-full ${product.is_reserved ? "bg-apartado" : "bg-ink"} px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.15em] text-cream`}>{product.is_reserved ? "Apartado" : "Vendido"}</span>}
          {!product.is_sold && !product.is_reserved && product.availability_note && <span className="absolute right-3 top-3 rounded-full bg-surface/85 px-3 py-1 text-[10px] font-medium text-ink">{product.availability_note}</span>}
        </div>
        <div className="min-h-[116px] space-y-[6px]">{product.category_name && <p className="text-[13px] text-smoke">{product.category_name}</p>}<h3 className="text-[16px] text-ink">{product.name}</h3><p className={`text-[15px] font-medium ${product.is_sold || product.is_reserved ? "text-iron-gray" : "text-bone-white"}`}>{formatPrice(product.price)}</p>{product.sizes.length > 0 && <div className="flex flex-wrap gap-1.5 pt-1">{product.sizes.slice(0, 3).map((size) => <span key={size} className="rounded-full border border-line px-2 py-1 text-[10px] text-smoke">{size}</span>)}{product.sizes.length > 3 && <span className="rounded-full border border-line px-2 py-1 text-[10px] text-smoke">+{product.sizes.length - 3}</span>}</div>}{product.is_reserved && <p className="text-[11px] text-amber-800">No disponible por ahora</p>}{!product.is_sold && !product.is_reserved && <p className="text-[11px] text-accent-dark">Pieza única</p>}</div>
      </Link>
      {showContact && !product.is_sold && <a href={buildWhatsAppLink(product, siteOrigin)} target="_blank" rel="noopener noreferrer" aria-label={`Consultar por WhatsApp sobre ${product.name}`} className="mt-4 flex min-h-11 items-center justify-center gap-2 rounded-full border border-accent-dark/50 py-3 text-center text-[12px] text-accent-dark transition-colors hover:bg-gold-accent hover:text-ink"><span aria-hidden="true">◌</span>{product.is_reserved ? "Preguntar si se libera" : "Consultar por WhatsApp"}</a>}
    </article>
  );
}
