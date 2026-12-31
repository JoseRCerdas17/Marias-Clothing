'use client';

import { useEffect, useCallback } from "react";
import Link from "next/link";
import ImageCarousel from "@/components/ImageCarousel";
import { Product } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { buildWhatsAppLink } from "@/lib/contact";

interface QuickViewModalProps {
  product: Product | null;
  isOpen: boolean;
  onClose: () => void;
}

export default function QuickViewModal({ product, isOpen, onClose }: QuickViewModalProps) {
  const handleEscape = useCallback((e: KeyboardEvent) => {
    if (e.key === "Escape") onClose();
  }, [onClose]);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
      window.addEventListener("keydown", handleEscape);
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen, handleEscape]);

  if (!isOpen || !product) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end md:items-center justify-center p-0 md:p-4"
      onClick={onClose}
    >
      <div className="absolute inset-0 bg-ink/80 backdrop-blur-sm animate-fade-in" />

      <div
        className="relative bg-carbon-canvas w-full md:max-w-[900px] md:max-h-[90vh] md:rounded-[24px] overflow-hidden animate-slide-up rounded-t-3xl md:rounded-b-3xl max-h-[85vh] overflow-auto"
        onClick={(e) => e.stopPropagation()}
        style={{
          animation: "slideUp 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards"
        }}
      >
        <style jsx>{`
          @keyframes slideUp {
            from {
              transform: translateY(100%);
            }
            to {
              transform: translateY(0);
            }
          }
        `}</style>

        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-10 w-11 h-11 rounded-full glass flex items-center justify-center hover:glass-light transition-all duration-300 active:scale-95"
          aria-label="Close modal"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        </button>

        <div className="grid md:grid-cols-2 gap-0">
          <ImageCarousel
            images={product.images}
            alt={product.name}
            className="aspect-[3/4] bg-line/5 md:aspect-auto md:min-h-[400px]"
            imageClassName="object-cover md:rounded-tl-[24px] md:rounded-bl-[24px]"
          >
            {(product.is_sold || product.is_reserved) && (
              <span className={`absolute top-4 left-4 rounded-full ${product.is_reserved ? "bg-apartado" : "bg-ink"} px-4 py-2 text-[12px] font-semibold uppercase tracking-[0.15em] text-cream backdrop-blur-sm`}>
                {product.is_reserved ? "Apartado" : "Vendido"}
              </span>
            )}
            {!product.is_sold && !product.is_reserved && product.availability_note && (
              <span className="absolute top-4 right-4 rounded-full bg-surface/85 px-4 py-2 text-[11px] font-medium tracking-[-0.02em] text-ink backdrop-blur-sm">
                {product.availability_note}
              </span>
            )}
          </ImageCarousel>

          <div className="p-6 md:p-10 flex flex-col">
            {product.category_name && (
              <p
                className="text-[12px] md:text-[13px] tracking-[0.15em] uppercase text-accent-dark mb-2 md:mb-3"
                style={{ fontFamily: "var(--font-dm-sans)" }}
              >
                {product.category_name}
              </p>
            )}

            <h2
              className="text-[26px] md:text-[32px] lg:text-[36px] tracking-[-0.02em] text-ink mb-3 md:mb-4"
              style={{ fontFamily: "var(--font-cormorant)", fontWeight: 400 }}
            >
              {product.name}
            </h2>

            <p
              className="text-[20px] md:text-[24px] tracking-[-0.30px] text-accent-dark mb-4 md:mb-6"
              style={{ fontFamily: "var(--font-dm-sans)", fontWeight: 600 }}
            >
              {formatPrice(product.price)}
            </p>

            {(product.is_sold || product.is_reserved) && (
              <p className={`mb-4 inline-flex w-fit rounded-full ${product.is_reserved ? "bg-apartado" : "bg-ink"} px-4 py-2 text-[12px] font-semibold uppercase tracking-[0.15em] text-cream`}>
                {product.is_reserved ? "Apartado · No disponible por ahora" : "Vendido"}
              </p>
            )}

            {!product.is_sold && !product.is_reserved && product.availability_note && (
              <p className="mb-4 inline-flex w-fit rounded-full border border-line px-4 py-2 text-[12px] font-medium tracking-[-0.02em] text-bone-white">
                {product.availability_note}
              </p>
            )}

            {product.description && (
              <p
                className="text-[14px] md:text-[15px] leading-relaxed text-iron-gray mb-4 md:mb-6"
                style={{ fontFamily: "var(--font-dm-sans)", fontWeight: 400 }}
              >
                {product.description}
              </p>
            )}

            {product.sizes && product.sizes.length > 0 && (
              <div className="mb-4 md:mb-6">
                <p
                  className="text-[12px] md:text-[13px] tracking-[0.1em] uppercase text-bone-white mb-3"
                  style={{ fontFamily: "var(--font-dm-sans)" }}
                >
                  Talla
                </p>
                <div className="flex flex-wrap gap-2">
                  {product.sizes.map((size) => (
                    <button
                      key={size}
                      className="min-w-[44px] min-h-[44px] px-4 py-2 rounded-full border border-line text-[13px] text-bone-white hover:border-accent-dark hover:text-accent-dark transition-colors duration-300 active:scale-95"
                      style={{ fontFamily: "var(--font-dm-sans)" }}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-auto pt-4 flex flex-col gap-3">
              <Link
                href={`/products/${product.slug}`}
                className="w-full py-4 rounded-full bg-accent text-ink text-center text-[14px] md:text-[15px] tracking-[-0.30px] hover:bg-gold-accent hover:text-ink transition-all duration-300 active:scale-[0.98]"
                style={{ fontFamily: "var(--font-dm-sans)", fontWeight: 500 }}
              >
                Ver todos los detalles
              </Link>
              {product.is_sold || product.is_reserved ? (
                <span
                  className="flex w-full cursor-not-allowed items-center justify-center rounded-full border border-line py-4 text-[14px] tracking-[-0.30px] text-iron-gray md:text-[15px]"
                  style={{ fontFamily: "var(--font-dm-sans)", fontWeight: 500 }}
                >
                  {product.is_reserved ? "Apartado · No disponible por ahora" : "Vendido"}
                </span>
              ) : (
                <a
                  href={buildWhatsAppLink(product)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-4 rounded-full border border-line text-bone-white text-[14px] md:text-[15px] tracking-[-0.30px] hover:border-accent-dark hover:text-accent-dark transition-all duration-300 flex items-center justify-center gap-2 active:scale-[0.98]"
                  style={{ fontFamily: "var(--font-dm-sans)", fontWeight: 500 }}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                  </svg>
                  {product.is_reserved ? "Preguntar si se libera" : "Consultar por WhatsApp"}
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
