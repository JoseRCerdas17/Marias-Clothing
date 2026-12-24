import type { Product } from "@/lib/api";
import { formatPrice } from "@/lib/format";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");

export const siteUrl = new URL(SITE_URL);
export const defaultOgImage = new URL("/og-default.jpg", siteUrl).toString();

function isCloudinaryUploadUrl(value: string) {
  try {
    const url = new URL(value);
    return (url.hostname === "res.cloudinary.com" || url.hostname.endsWith(".cloudinary.com")) && url.pathname.includes("/image/upload/");
  } catch {
    return false;
  }
}

function isImageResource(value: string) {
  try {
    const pathname = new URL(value).pathname.toLowerCase();
    const extension = pathname.match(/\.([a-z0-9]+)$/)?.[1];
    return !extension || ["jpg", "jpeg", "png", "webp", "gif", "avif"].includes(extension);
  } catch {
    return false;
  }
}

export function absoluteImageUrl(image: string | null | undefined) {
  if (!image) return defaultOgImage;
  const absolute = image.startsWith("/product-images/") ? new URL(image, API_URL).toString() : image;
  return cloudinaryImageUrl(absolute, "c_pad,w_1200,h_630,b_auto,q_auto,f_jpg") || defaultOgImage;
}

export function cloudinaryImageUrl(image: string | null | undefined, transformation: string) {
  if (!image || !isCloudinaryUploadUrl(image) || !isImageResource(image)) return image || null;
  const url = new URL(image);
  const marker = "/image/upload/";
  const markerIndex = url.pathname.indexOf(marker);
  const prefix = url.pathname.slice(0, markerIndex + marker.length);
  const rest = url.pathname.slice(markerIndex + marker.length).split("/");
  const firstSegment = rest[0] || "";
  const hasTransformation = firstSegment.includes(",") || /^(c|w|h|q|f|b|g|ar|dpr|e|fl)_/.test(firstSegment);
  if (hasTransformation) return image;
  url.pathname = `${prefix}${transformation}/${rest.join("/")}`;
  return url.toString();
}

export function cardImageUrl(image: string | null | undefined) {
  return cloudinaryImageUrl(image, "c_fill,w_600,q_auto,f_auto");
}

export function detailImageUrl(image: string | null | undefined) {
  return cloudinaryImageUrl(image, "w_1000,q_auto,f_auto");
}

export function productMetadataDescription(product: Product) {
  if (product.is_reserved) return "Apartado. Pregúntanos por prendas similares.";
  if (product.is_sold) return "Vendido. Pregúntanos por prendas similares.";

  const parts = [
    Number.isFinite(product.price) ? `${formatPrice(product.price).replace(/\u00a0/g, " ")}.` : "",
    product.sizes.length ? `${product.sizes.length === 1 ? "Talla" : "Tallas"} ${product.sizes.join(", ")}.` : "",
    "Pieza única.",
    "Disponible por WhatsApp.",
  ].filter(Boolean);
  return parts.join(" ");
}
