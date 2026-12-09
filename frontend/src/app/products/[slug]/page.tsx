import Link from "next/link";
import { notFound } from "next/navigation";
import Header from "@/components/Header";
import ImageCarousel from "@/components/ImageCarousel";
import ProductImage from "@/components/ProductImage";
import { getProduct, getProducts } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { buildWhatsAppLink } from "@/lib/contact";
import type { Metadata } from "next";
import { cache } from "react";
import { absoluteImageUrl, detailImageUrl, productMetadataDescription, siteUrl } from "@/lib/metadata";
import { storeInfo } from "@/lib/storeInfo";

export const dynamic = "force-dynamic";

const getCachedProduct = cache(getProduct);

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const product = await getCachedProduct(slug);
  if (!product) return {};

  const title = `${product.name} | María's Clothing`;
  const description = productMetadataDescription(product);
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: new URL(`/products/${product.slug}`, siteUrl).toString(),
      siteName: "María's Clothing",
      locale: "es_CR",
      type: "website",
      images: [{ url: absoluteImageUrl(product.images[0]), width: 1200, height: 630, alt: product.name }],
    },
    twitter: { card: "summary_large_image" },
  };
}

function ActionPill({ children, href, className = "" }: { children: React.ReactNode; href: string; className?: string }) {
  return (
    <Link
      href={href}
      className={`inline-block bg-white text-black text-[15px] tracking-[-0.30px] px-[32px] py-[16px] rounded-[9999px] hover:bg-ash-veil transition-colors ${className}`}
      style={{ fontWeight: 500 }}
    >
      {children}
    </Link>
  );
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await getCachedProduct(slug);

  if (!product) {
    notFound();
  }

  const relatedProducts = await getProducts({ category: product.category_name?.toLowerCase().replace(" ", "-") });
  const filteredRelated = relatedProducts.filter((p) => p.slug !== slug).slice(0, 4);

  const whatsappUrl = buildWhatsAppLink(product);

  return (
    <main className="bg-carbon-canvas min-h-screen pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-0">
      <Header />

      <section className="pt-[120px] pb-[80px] px-6">
        <div className="max-w-[1200px] mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-[47px] items-start">
            <ImageCarousel
              images={product.images.map((image) => detailImageUrl(image) || image)}
              fallbackImages={product.images}
              alt={product.name}
              loading="eager"
              fetchPriority="high"
              className={`aspect-[3/4] rounded-[17.6px] border border-white/10 bg-ash-veil/10 ${product.is_sold || product.is_reserved ? "grayscale opacity-75" : ""}`}
            >
              {(product.is_sold || product.is_reserved) && (
                <span className="absolute left-4 top-4 rounded-full bg-black/80 px-4 py-2 text-[12px] font-semibold uppercase tracking-[0.15em] text-white backdrop-blur-sm">
                  {product.is_reserved ? "Apartado" : "Vendido"}
                </span>
              )}
              {product.availability_note && (
                <span className="absolute right-4 top-4 rounded-full bg-white/85 px-4 py-2 text-[11px] font-medium tracking-[-0.02em] text-black backdrop-blur-sm">
                  {product.availability_note}
                </span>
              )}
            </ImageCarousel>

            <div className="lg:sticky lg:top-[120px] space-y-[26px]">
              {product.category_name && (
                <p
                  className="text-[13px] tracking-[-0.26px] text-smoke"
                  style={{ fontWeight: 400 }}
                >
                  {product.category_name}
                </p>
              )}

              <h1
                className="text-[35px] tracking-[-1.16px] text-white"
                style={{ fontWeight: 450, lineHeight: 1.11 }}
              >
                {product.name}
              </h1>

              <p
                className="text-[26px] tracking-[-0.78px] text-white"
                style={{ fontWeight: 450, lineHeight: 1.14 }}
              >
                {formatPrice(product.price)}
              </p>

              {!product.is_sold && !product.is_reserved && <p className="text-[13px] text-gold-accent">Pieza única</p>}
              {!product.is_sold && <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" aria-label={`Consultar por WhatsApp sobre ${product.name}`} className="hidden min-h-12 w-fit items-center rounded-full border border-gold-accent/50 px-6 py-3 text-[14px] text-gold-accent transition-colors hover:bg-gold-accent hover:text-black md:inline-flex">{product.is_reserved ? "Preguntar si se libera" : "Consultar por WhatsApp"}</a>}
              <p className="text-[12px] leading-relaxed text-iron-gray">{storeInfo.freeDelivery} · Pago por {storeInfo.paymentMethods}</p>

              {product.is_sold && (
                <p className="inline-flex w-fit rounded-full border border-gold-accent/50 px-4 py-2 text-[12px] font-semibold uppercase tracking-[0.15em] text-gold-accent">
                  Vendido
                </p>
              )}
              {product.is_reserved && <p className="inline-flex w-fit rounded-full border border-amber-300/50 px-4 py-2 text-[12px] font-semibold uppercase tracking-[0.15em] text-amber-300">Apartado · No disponible por ahora</p>}

              {product.availability_note && (
                <p className="inline-flex w-fit rounded-full border border-white/20 px-4 py-2 text-[12px] font-medium tracking-[-0.02em] text-bone-white">
                  {product.availability_note}
                </p>
              )}

              {product.description && (
                <p
                  className="text-[15px] tracking-[-0.30px] text-ash-veil leading-[1.5]"
                  style={{ fontWeight: 400 }}
                >
                  {product.description}
                </p>
              )}

              {product.sizes.length > 0 && (
                <div className="space-y-[12px]">
                  <p
                    className="text-[15px] tracking-[-0.30px] text-bone-white"
                    style={{ fontWeight: 450 }}
                  >
                    Tallas disponibles
                  </p>
                  <div className="flex flex-wrap gap-[12px]">
                    {product.sizes.map((size) => (
                      <span
                        key={size}
                        className="px-[16px] py-[8px] border border-white/20 rounded-[9999px] text-[15px] tracking-[-0.30px] text-white"
                        style={{ fontWeight: 400 }}
                      >
                        {size}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {product.colors.length > 0 && (
                <div className="space-y-[12px]">
                  <p
                    className="text-[15px] tracking-[-0.30px] text-bone-white"
                    style={{ fontWeight: 450 }}
                  >
                    Colores disponibles
                  </p>
                  <div className="flex flex-wrap gap-[12px]">
                    {product.colors.map((color) => (
                      <span
                        key={color}
                        className="px-[16px] py-[8px] border border-white/20 rounded-[9999px] text-[15px] tracking-[-0.30px] text-white"
                        style={{ fontWeight: 400 }}
                      >
                        {color}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-[18px] space-y-[16px]">
                {product.is_sold ? (
                  <div className="flex flex-wrap gap-3"><span className="inline-flex min-h-11 items-center rounded-[9999px] bg-iron-gray/40 px-[32px] py-[16px] text-[15px] text-white">Vendido</span><ActionPill href="/products">Volver al catálogo</ActionPill><ActionPill href={whatsappUrl} className="bg-gold-accent text-black hover:bg-white">Preguntar por algo similar</ActionPill></div>
                ) : product.is_reserved ? <div className="flex flex-wrap gap-3"><span className="inline-flex min-h-11 items-center rounded-[9999px] bg-amber-300/20 px-[32px] py-[16px] text-[15px] text-amber-200">Apartado · No disponible por ahora</span><ActionPill href="/products">Volver al catálogo</ActionPill></div> : null}

                <p
                  className="text-center text-[15px] tracking-[-0.30px] text-iron-gray"
                  style={{ fontWeight: 400 }}
                >

                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {filteredRelated.length > 0 && (
        <section className="bg-ash-veil py-[80px] px-6">
          <div className="max-w-[1200px] mx-auto">
            <div className="text-center mb-[47px]">
              <p
                className="text-[21px] tracking-[-0.61px] text-iron-gray"
                style={{ fontWeight: 400, lineHeight: 1.15 }}
              >
                También te puede gustar
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-[18px]">
              {filteredRelated.map((related) => (
                <Link
                  key={related.id}
                  href={`/products/${related.slug}`}
                  className="bg-white rounded-[17.6px] p-[26px] hover:opacity-90 transition-opacity"
                >
                  <div className="relative aspect-[3/4] mb-[18px] overflow-hidden rounded-[12px] bg-ash-veil/20">
                    <ProductImage
                      src={related.images[0] || null}
                      alt={related.name}
                      className={`object-cover ${related.is_sold || related.is_reserved ? "grayscale opacity-65" : ""}`}
                    />
                      {(related.is_sold || related.is_reserved) && (
                        <span className="absolute top-3 left-3 rounded-full bg-black/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.15em] text-white backdrop-blur-sm">
                          {related.is_reserved ? "Apartado" : "Vendido"}
                        </span>
                      )}
                      {related.availability_note && (
                        <span className="absolute top-3 right-3 rounded-full bg-white/85 px-3 py-1 text-[10px] font-medium tracking-[-0.02em] text-black backdrop-blur-sm">
                          {related.availability_note}
                        </span>
                      )}
                    </div>
                  <h3 className="text-[16px] tracking-[-0.02em] text-black" style={{ fontWeight: 450 }}>
                    {related.name}
                  </h3>
                  <p className="text-[15px] tracking-[-0.30px] text-black mt-[6px]" style={{ fontWeight: 500 }}>
                    {formatPrice(related.price)}
                  </p>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}
      <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" aria-label={`${product.is_sold ? "Preguntar por algo similar" : product.is_reserved ? "Preguntar si se libera" : "Consultar por WhatsApp"} sobre ${product.name}`} className="fixed inset-x-4 bottom-[env(safe-area-inset-bottom)] z-50 flex min-h-12 items-center justify-center rounded-full bg-gold-accent px-5 py-3 text-center text-[14px] font-medium text-black shadow-[0_8px_30px_rgba(0,0,0,0.4)] md:hidden">{product.is_sold ? "Preguntar por algo similar" : product.is_reserved ? "Preguntar si se libera" : "Consultar por WhatsApp"}</a>
    </main>
  );
}
