import { formatPrice } from "@/lib/format";

export const WHATSAPP_NUMBER = "50663385129";

export function productWhatsAppUrl(name: string, price: number, imageUrl?: string) {
  const message = encodeURIComponent(
    [
      `Hola, estoy interesado/a en ${name} (${formatPrice(price)}).`,
      imageUrl ? `Imagen del producto: ${imageUrl}` : null,
    ]
      .filter(Boolean)
      .join("\n"),
  );

  return `https://wa.me/${WHATSAPP_NUMBER}?text=${message}`;
}
