'use client';

import { useRef, useState } from "react";
import Link from "next/link";
import { Category, Product, UpcomingProduct } from "@/lib/api";
import { formatArrivalMonth, formatPrice } from "@/lib/format";
import ImageCarousel from "@/components/ImageCarousel";
import ProductImage from "@/components/ProductImage";
import ScrollProgress from "@/components/ScrollProgress";
import BackToTop from "@/components/BackToTop";
import QuickViewModal from "@/components/QuickViewModal";
import BottomNav from "@/components/BottomNav";
import { buildWhatsAppContactLink, buildWhatsAppLink } from "@/lib/contact";
import { cardImageUrl, detailImageUrl } from "@/lib/metadata";
import StoreTrust from "@/components/StoreTrust";
import { storeInfo } from "@/lib/storeInfo";

function useParallax(speed: number = 0.5) {
  const ref = useRef<HTMLDivElement>(null);

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const x = (e.clientX - rect.left - rect.width / 2) * speed;
    const y = (e.clientY - rect.top - rect.height / 2) * speed;
    ref.current.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  };

  const handleMouseLeave = () => {
    if (ref.current) {
      ref.current.style.transform = 'translate3d(0, 0, 0)';
    }
  };

  return { ref, handleMouseMove, handleMouseLeave };
}

function SectionTitle({ label, title, light = false }: { label: string; title: string; light?: boolean }) {
  return (
    <div className="text-center space-y-[12px] mb-[80px]">
      <p
        className={`text-[21px] tracking-[-0.61px] ${light ? "text-iron-gray" : "text-smoke"}`}
        style={{ fontFamily: "var(--font-dm-sans)", fontWeight: 400, lineHeight: 1.15 }}
      >
        {label}
      </p>
      <h2
        className={`text-[53px] tracking-[-3.18px] ${light ? "text-ink" : "text-ink"}`}
        style={{ fontFamily: "var(--font-cormorant)", fontWeight: 300, lineHeight: 0.8 }}
      >
        {title}
      </h2>
    </div>
  );
}

function AnimatedSection({ children, className = "", delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  return (
    <div
      className={`animate-fade-up ${className}`}
      style={{ animationDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
}

function MagneticButton({ children, href, className = "" }: { children: React.ReactNode; href: string; className?: string }) {
  const buttonRef = useRef<HTMLAnchorElement>(null);

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left - rect.width / 2) * 0.2;
    const y = (e.clientY - rect.top - rect.height / 2) * 0.2;
    buttonRef.current.style.transform = `translate(${x}px, ${y}px)`;
  };

  const handleMouseLeave = () => {
    if (buttonRef.current) {
      buttonRef.current.style.transform = 'translate(0, 0)';
    }
  };

  return (
    <Link
      ref={buttonRef}
      href={href}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`inline-block bg-accent text-ink text-[15px] tracking-[-0.30px] px-[32px] py-[16px] rounded-[9999px] hover:bg-gold-accent hover:text-ink transition-all duration-300 ${className}`}
      style={{ fontFamily: "var(--font-dm-sans)", fontWeight: 500 }}
    >
      {children}
    </Link>
  );
}

function ProductHero({ products, hasAvailableProducts, siteOrigin }: { products: Product[]; hasAvailableProducts: boolean; siteOrigin: string }) {
  const heroProduct = products[0];
  const floatingProducts = products.slice(1, 5);
  const { ref: heroRef, handleMouseMove, handleMouseLeave } = useParallax(0.03);
  const float1Ref = useRef<HTMLDivElement>(null);
  const float2Ref = useRef<HTMLDivElement>(null);
  const float3Ref = useRef<HTMLDivElement>(null);
  const float4Ref = useRef<HTMLDivElement>(null);
  const floatRefs = [float1Ref, float2Ref, float3Ref, float4Ref];

  const handleFloatMouseMove = (index: number) => (e: React.MouseEvent) => {
    const ref = floatRefs[index];
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const x = (e.clientX - rect.left - rect.width / 2) * 0.08;
    const y = (e.clientY - rect.top - rect.height / 2) * 0.08;
    ref.current.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${[-15, 12, -8, 18][index]}deg)`;
  };

  const handleFloatMouseLeave = (index: number) => () => {
    const ref = floatRefs[index];
    if (ref.current) {
      ref.current.style.transform = `translate3d(0, 0, 0) rotate(${[-15, 12, -8, 18][index]}deg)`;
    }
  };

  const rotations = [-15, 12, -8, 18];
  const positions = [
    { top: "10%", left: "5%" },
    { top: "15%", right: "8%" },
    { bottom: "20%", left: "10%" },
    { bottom: "15%", right: "5%" },
  ];

  return (
    <section
      className="min-h-screen bg-carbon-canvas flex flex-col items-center justify-center pt-[100px] pb-[120px] px-6 relative overflow-hidden gradient-mesh"
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      <div
        ref={heroRef}
        className="relative w-full max-w-[800px] aspect-square flex items-center justify-center parallax-layer"
      >
        {heroProduct && (
          <div className="relative w-[65%] h-[75%] z-10 animate-float">
            <div className="absolute inset-0 bg-gradient-to-br from-accent-dark/20 to-transparent rounded-full blur-3xl opacity-30" />
            <ProductImage
               src={detailImageUrl(heroProduct.images[0])}
               fallbackSrc={heroProduct.images[0] || null}
               alt={heroProduct.name}
               loading="eager"
                 className={`object-contain drop-shadow-[0_10px_40px_rgba(168,50,111,0.2)] ${heroProduct.is_sold || heroProduct.is_reserved ? "grayscale opacity-65" : ""}`}
             />
             {(heroProduct.is_sold || heroProduct.is_reserved) && <span className={`absolute left-1/2 top-4 -translate-x-1/2 rounded-full ${heroProduct.is_reserved ? "bg-apartado" : "bg-ink"} px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.15em] text-cream`}>{heroProduct.is_reserved ? "Apartado" : "Vendido"}</span>}
          </div>
        )}

        {floatingProducts.map((product, index) => {
          const pos = positions[index] || positions[0];
          return (
            <div
              key={product.id}
              ref={floatRefs[index]}
                className={`absolute w-[15%] aspect-[3/4] parallax-layer transition-transform duration-500 ease-out ${product.is_sold || product.is_reserved ? "grayscale opacity-65" : ""}`}
              style={{
                transform: `rotate(${rotations[index]}deg)`,
                ...pos,
              }}
              onMouseMove={handleFloatMouseMove(index)}
              onMouseLeave={handleFloatMouseLeave(index)}
            >
              <ProductImage
                 src={cardImageUrl(product.images[0])}
                 fallbackSrc={product.images[0] || null}
                alt={product.name}
                className="object-contain drop-shadow-[0_10px_30px_rgba(0,0,0,0.5)]"
              />
            </div>
          );
        })}
      </div>

       <div className="mt-[47px] text-center relative z-10">
         {!hasAvailableProducts && <p className="mx-auto mb-4 max-w-[360px] text-[15px] leading-relaxed text-accent-dark">Nuestras prendas vuelan. Muy pronto llegan nuevas.</p>}
        <AnimatedSection delay={100}>
          <p
            className="text-[21px] tracking-[-0.61px] text-smoke"
            style={{ fontFamily: "var(--font-dm-sans)", fontWeight: 400, lineHeight: 1.15 }}
          >
            Maria&apos;s Clothing
          </p>
        </AnimatedSection>
        <AnimatedSection delay={250}>
          <h1
            className="text-[47px] md:text-[72px] tracking-[-2.35px] md:tracking-[-4px] text-ink mt-[12px]"
            style={{ fontFamily: "var(--font-cormorant)", fontWeight: 300, lineHeight: 1 }}
          >
             Nueva colección
          </h1>
        </AnimatedSection>
      </div>

       <AnimatedSection delay={400} className="mt-[41px] flex flex-wrap justify-center gap-3">
         <MagneticButton href="/products">Ver colección</MagneticButton>
         <a href={heroProduct ? buildWhatsAppLink(heroProduct, siteOrigin) : buildWhatsAppContactLink()} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center rounded-full border border-accent-dark/50 px-6 py-3 text-[15px] text-accent-dark transition-colors hover:bg-gold-accent hover:text-ink">Consultar por WhatsApp</a>
      </AnimatedSection>

      <AnimatedSection delay={550}>
        <p
          className="mt-[18px] text-[15px] tracking-[-0.30px] text-iron-gray"
          style={{ fontFamily: "var(--font-dm-sans)", fontWeight: 400 }}
        >
            {storeInfo.freeDelivery}
         </p>
       </AnimatedSection>
        {!hasAvailableProducts && <div className="mt-5 flex flex-wrap justify-center gap-3 text-[13px]"><Link href="/proximamente" className="rounded-full border border-accent-dark/50 px-4 py-3 text-accent-dark">Ver próximos ingresos</Link><a href={buildWhatsAppContactLink()} target="_blank" rel="noopener noreferrer" className="rounded-full border border-line px-4 py-3 text-ink">Escribir por WhatsApp</a><a href={storeInfo.instagramUrl} target="_blank" rel="noopener noreferrer" className="rounded-full border border-line px-4 py-3 text-ink">Ver Instagram</a></div>}

      <div className="absolute bottom-0 left-0 right-0 h-[200px] bg-gradient-to-t from-carbon-canvas to-transparent pointer-events-none" />
    </section>
  );
}

interface ProductShowcaseProps {
  products: Product[];
  title: string;
  subtitle: string;
  imageIndex?: number;
  reverse?: boolean;
  onQuickView?: (product: Product) => void;
  siteOrigin: string;
}

function ProductShowcase({ products, title, subtitle, imageIndex = 0, reverse = false, onQuickView, siteOrigin }: ProductShowcaseProps) {
  return (
    <section className={`bg-ash-veil py-[100px] px-6 relative ${reverse ? 'diagonal-clip' : ''}`}>
      {reverse && <div className="absolute top-0 left-0 right-0 h-[100px] bg-carbon-canvas" />}
      <div className="max-w-[1400px] mx-auto">
        <AnimatedSection>
          <SectionTitle label={subtitle} title={title} light />
        </AnimatedSection>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-[24px]">
          {products.map((product, index) => {
            const displayImage = product.images[imageIndex] || product.images[0];

            return (
              <AnimatedSection
                key={product.id}
                delay={index * 100}
                className={`
                  group relative
                  ${reverse && index === 1 ? 'md:translate-y-12' : ''}
                  ${reverse && index === 2 ? 'md:-translate-y-8' : ''}
                `}
              >
                <div className="glass-light rounded-[20px] p-[20px] md:p-[26px] transition-all duration-500 group-hover:-translate-y-2 group-hover:shadow-[0_20px_60px_rgba(0,0,0,0.15)]">
                  <div className="relative aspect-[3/4] mb-[18px] overflow-hidden rounded-[12px] bg-line">
                    <ProductImage
                      src={cardImageUrl(displayImage)}
                      fallbackSrc={displayImage || null}
                      alt={product.name}
                       loading={index < 4 ? "eager" : "lazy"}
                       fetchPriority={index === 0 ? "high" : "auto"}
                        className={`object-cover transition-transform duration-700 group-hover:scale-110 ${product.is_sold || product.is_reserved ? "grayscale opacity-65" : ""}`}
                    />
                    {(product.is_sold || product.is_reserved) && (
                      <span className={`absolute top-4 left-4 rounded-full ${product.is_reserved ? "bg-apartado" : "bg-ink"} px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.15em] text-cream backdrop-blur-sm`}>
                          {product.is_reserved ? "Apartado" : "Vendido"}
                      </span>
                    )}
                    {!product.is_sold && !product.is_reserved && product.availability_note && (
                      <span className="absolute top-4 right-4 rounded-full bg-surface/85 px-3 py-1 text-[10px] font-medium tracking-[-0.02em] text-ink backdrop-blur-sm">
                        {product.availability_note}
                      </span>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent md:opacity-0 opacity-100 transition-opacity duration-500" />

                    <div className="absolute bottom-4 left-4 right-4 flex gap-2 md:opacity-0 opacity-100 transition-all duration-300 md:translate-y-2 translate-y-0 group-hover:md:translate-y-0">
                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          onQuickView?.(product);
                        }}
                        className="flex-1 py-2 rounded-full bg-ink/80 backdrop-blur-sm text-cream text-[12px] tracking-wide hover:bg-gold-accent hover:text-ink transition-colors"
                        style={{ fontFamily: "var(--font-dm-sans)" }}
                      >
                         Vista rápida
                      </button>
                    </div>
                  </div>

                  <div className="space-y-[6px]">
                    {product.category_name && (
                      <p
                        className="text-[13px] tracking-[-0.26px] text-iron-gray"
                        style={{ fontFamily: "var(--font-dm-sans)", fontWeight: 400 }}
                      >
                        {product.category_name}
                      </p>
                    )}
                    <h3
                      className="text-[16px] tracking-[-0.02em] text-ink"
                      style={{ fontFamily: "var(--font-cormorant)", fontWeight: 500 }}
                    >
                      {product.name}
                    </h3>
                    <p
                      className="text-[15px] tracking-[-0.30px] text-ink"
                      style={{ fontFamily: "var(--font-dm-sans)", fontWeight: 600 }}
                    >
                      {formatPrice(product.price)}
                    </p>
                    <div className="min-h-[42px] pt-1">
                      {product.sizes.length > 0 && <div className="flex flex-wrap gap-1.5">{product.sizes.slice(0, 3).map((size) => <span key={size} className="rounded-full border border-black/15 px-2 py-1 text-[10px] text-iron-gray">{size}</span>)}{product.sizes.length > 3 && <span className="rounded-full border border-black/15 px-2 py-1 text-[10px] text-iron-gray">+{product.sizes.length - 3}</span>}</div>}
                       {!product.is_sold && !product.is_reserved && <p className="mt-1 text-[11px] text-accent-dark">Pieza única</p>}
                    </div>
                     {(product.is_reserved || !product.is_sold) && <a href={buildWhatsAppLink(product, siteOrigin)} target="_blank" rel="noopener noreferrer" aria-label={`Consultar por WhatsApp sobre ${product.name}`} className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-full border border-accent-dark/50 py-2 text-center text-[12px] text-ink transition-colors hover:bg-gold-accent"><span aria-hidden="true">◌</span>{product.is_reserved ? "Preguntar si se libera" : "Consultar por WhatsApp"}</a>}
                  </div>

                  <div className="absolute bottom-[20px] right-[20px] opacity-0 group-hover:opacity-100 transition-all duration-300 translate-y-2 group-hover:translate-y-0">
                    <Link
                      href={`/products/${product.slug}`}
                      className="w-10 h-10 rounded-full bg-ink text-cream flex items-center justify-center hover:bg-gold-accent hover:text-ink transition-colors"
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M5 12h14M12 5l7 7-7 7" />
                      </svg>
                    </Link>
                  </div>
                </div>
              </AnimatedSection>
            );
          })}
        </div>

        <AnimatedSection delay={500} className="mt-[60px] text-center">
           <MagneticButton href="/products" className="bg-ink text-cream hover:bg-gold-accent hover:text-ink">Ver catálogo</MagneticButton>
        </AnimatedSection>
      </div>
    </section>
  );
}

function UpcomingTeaser({ products }: { products: UpcomingProduct[] }) {
  if (products.length === 0) return null;

  return (
    <section className="bg-carbon-canvas px-6 py-[100px] relative overflow-hidden">
      <div className="pointer-events-none absolute left-1/2 top-0 h-[360px] w-[360px] -translate-x-1/2 rounded-full bg-gold-accent/10 blur-[120px]" />
      <div className="mx-auto max-w-[1200px] relative z-10">
        <AnimatedSection>
          <SectionTitle label="Muy pronto" title="Próximos ingresos" />
        </AnimatedSection>

        <div className="grid grid-cols-1 gap-[18px] md:grid-cols-3">
          {products.map((product, index) => (
            <AnimatedSection key={product.id} delay={index * 100}>
              <article className="group rounded-[20px] border border-line bg-surface/70 p-[20px] transition-all duration-500 hover:-translate-y-2 hover:border-line hover:shadow-[0_20px_60px_rgba(0,0,0,0.25)]">
                <ImageCarousel
                  images={product.images}
                  alt={product.name}
                  className="mb-[18px] aspect-[3/4] rounded-[12px] bg-line/60"
                  imageClassName="object-cover transition-transform duration-700 group-hover:scale-110"
                >
                  <span className="absolute left-4 top-4 rounded-full bg-gold-accent px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.15em] text-ink">
                    Próximamente
                  </span>
                </ImageCarousel>

                <div className="space-y-[7px]">
                  <p className="text-[13px] tracking-[-0.26px] text-iron-gray">
                    {product.category_name || "Nueva pieza"}
                  </p>
                  <h3 className="text-[18px] tracking-[-0.02em] text-ink" style={{ fontFamily: "var(--font-cormorant)", fontWeight: 500 }}>
                    {product.name}
                  </h3>
                  <p className="text-[14px] tracking-[-0.30px] text-accent-dark">
                    {formatArrivalMonth(product.expected_arrival_date)}
                  </p>
                </div>
              </article>
            </AnimatedSection>
          ))}
        </div>

        <AnimatedSection delay={350} className="mt-[60px] text-center">
          <MagneticButton href="/proximamente">Ver todo</MagneticButton>
        </AnimatedSection>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="bg-carbon-canvas border-t border-line py-[60px] px-6 relative">
      <div className="absolute inset-0 gradient-mesh opacity-30" />
      <div className="max-w-[1200px] mx-auto text-center relative z-10">
        <AnimatedSection>
          <p
            className="text-[15px] tracking-[-0.30px] text-iron-gray"
            style={{ fontFamily: "var(--font-dm-sans)", fontWeight: 400 }}
          >
            © 2026 Maria&apos;s Clothing. All rights reserved.
          </p>
        </AnimatedSection>
        <AnimatedSection delay={150}>
          <p
            className="text-[13px] tracking-[-0.26px] text-iron-gray/60 mt-[12px]"
            style={{ fontFamily: "var(--font-cormorant)", fontWeight: 400 }}
          >
             Moda seleccionada con intención.
          </p>
        </AnimatedSection>
      </div>
    </footer>
  );
}

interface HomeClientProps {
  products: Product[];
  upcomingProducts: UpcomingProduct[];
  hasAvailableProducts: boolean;
  categories: Category[];
  siteOrigin: string;
}

function CategoryChips({ categories }: { categories: Category[] }) {
  if (categories.length === 0) return null;
  return <section className="bg-carbon-canvas px-6 py-8"><div className="mx-auto flex max-w-[1200px] flex-wrap justify-center gap-2"><p className="sr-only">Categorías</p>{categories.map((category) => <Link key={category.id} href={`/categories/${category.slug}`} className="inline-flex min-h-11 items-center rounded-full border border-line px-4 py-3 text-[12px] text-ink transition-colors hover:border-accent-dark hover:text-accent-dark">{category.name}</Link>)}</div></section>;
}

export default function HomeClient({ products, upcomingProducts, hasAvailableProducts, categories, siteOrigin }: HomeClientProps) {
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [isQuickViewOpen, setIsQuickViewOpen] = useState(false);

  const handleQuickView = (product: Product) => {
    setQuickViewProduct(product);
    setIsQuickViewOpen(true);
  };

  return (
    <>
      <ScrollProgress />
      <BackToTop />

      <ProductHero products={products} hasAvailableProducts={hasAvailableProducts} siteOrigin={siteOrigin} />
      <CategoryChips categories={categories} />

      <ProductShowcase
        products={products}
           title="Disponibles ahora"
           subtitle="Pieza única"
        onQuickView={handleQuickView}
        siteOrigin={siteOrigin}
      />

      <UpcomingTeaser products={upcomingProducts} />
      <StoreTrust compact />

      <Footer />
      <BottomNav />

      <QuickViewModal
        product={quickViewProduct}
        isOpen={isQuickViewOpen}
        onClose={() => setIsQuickViewOpen(false)}
      />
    </>
  );
}
