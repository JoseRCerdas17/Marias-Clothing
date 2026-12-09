import { formatPrice } from "@/lib/format";
import type { Product } from "@/lib/api";

export const WHATSAPP_NUMBER = "50663385129";

function productDetailUrl(product: Product, origin?: string) {
  const configuredOrigin = origin || process.env.NEXT_PUBLIC_SITE_URL;
  return configuredOrigin ? new URL(`/products/${product.slug}`, configuredOrigin).toString() : `/products/${product.slug}`;
}

export function buildWhatsAppLink(product: Product, origin?: string) {
  const message = product.is_reserved
    ? `Hola! Vi que ${product.name} está apartada. ¿Me avisas si se libera o tienes algo similar? ${productDetailUrl(product, origin)}`
    : product.is_sold
    ? `Hola! Vi que ${product.name} ya se vendió. ¿Tienen algo similar? ${productDetailUrl(product, origin)}`
    : [
        `Hola! Me interesa esta prenda: ${product.name}.`,
        Number.isFinite(product.price) ? `Precio: ${formatPrice(product.price)}.` : null,
        product.sizes.length ? `${product.sizes.length === 1 ? "Talla" : "Tallas"}: ${product.sizes.join(", ")}.` : null,
        productDetailUrl(product, origin),
      ].filter(Boolean).join(" ");

  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

export function buildWhatsAppContactLink(message = "Hola, quisiera consultar por prendas similares y próximos ingresos.") {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}
