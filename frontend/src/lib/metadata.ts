import type { Product } from "@/lib/api";
import { formatPrice } from "@/lib/format";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");

export const siteUrl = new URL(SITE_URL);
export const defaultOgImage = new URL("/icon.svg", siteUrl).toString();

function isCloudinaryUploadUrl(value: string) {
  try {
    const url = new URL(value);
    return (url.hostname === "res.cloudinary.com" || url.hostname.endsWith(".cloudinary.com")) && url.pathname.includes("/image/upload/");
  } catch {
    return false;
  }
}

export function absoluteImageUrl(image: string | null | undefined) {
  if (!image) return defaultOgImage;
  const absolute = image.startsWith("/product-images/") ? new URL(image, API_URL).toString() : image;
  if (!isCloudinaryUploadUrl(absolute)) return absolute;
  return absolute.replace("/image/upload/", "/image/upload/c_pad,w_1200,h_630,b_auto,q_auto,f_jpg/");
}

export function productMetadataDescription(product: Product) {
  if (product.is_sold) return "Vendido. Pregúntanos por prendas similares.";

  const parts = [
    Number.isFinite(product.price) ? `${formatPrice(product.price).replace(/\u00a0/g, " ")}.` : "",
    product.sizes.length ? `${product.sizes.length === 1 ? "Talla" : "Tallas"} ${product.sizes.join(", ")}.` : "",
    "Pieza única.",
    "Disponible por WhatsApp.",
  ].filter(Boolean);
  return parts.join(" ");
}
