import Link from "next/link";
import ProductImage from "@/components/ProductImage";
import { Product } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { productWhatsAppUrl } from "@/lib/contact";

export default function PublicProductCard({ product, showContact = false }: { product: Product; showContact?: boolean }) {
  return (
    <article className="group rounded-[17.6px] border border-white/10 bg-transparent p-[26px] transition-colors hover:border-white/30">
      <Link href={`/products/${product.slug}`} className="block">
        <div className="relative mb-[18px] aspect-[3/4] overflow-hidden rounded-[12px] bg-ash-veil/10">
          {product.images[0] ? <ProductImage src={product.images[0]} alt={product.name} className={`object-cover transition-transform duration-500 group-hover:scale-105 ${product.is_sold ? "grayscale opacity-65" : ""}`} /> : <div className="absolute inset-0 flex items-center justify-center text-sm text-iron-gray">Sin imagen</div>}
          {product.is_sold && <span className="absolute left-3 top-3 rounded-full bg-black/85 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.15em] text-white">Vendido</span>}
          {product.availability_note && <span className="absolute right-3 top-3 rounded-full bg-white/85 px-3 py-1 text-[10px] font-medium text-black">{product.availability_note}</span>}
        </div>
        <div className="space-y-[6px]">{product.category_name && <p className="text-[13px] text-smoke">{product.category_name}</p>}<h3 className="text-[16px] text-white">{product.name}</h3><p className="text-[15px] font-medium text-bone-white">{formatPrice(product.price)}</p></div>
      </Link>
      {showContact && !product.is_sold && <a href={productWhatsAppUrl(product.name, product.price, product.images[0])} target="_blank" rel="noopener noreferrer" className="mt-4 block min-h-11 rounded-full border border-gold-accent/50 py-3 text-center text-[12px] text-gold-accent transition-colors hover:bg-gold-accent hover:text-black">Consultar por WhatsApp</a>}
    </article>
  );
}
