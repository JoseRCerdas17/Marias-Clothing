import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, DM_Sans } from "next/font/google";
import "./globals.css";
import GlobalCursor from "@/components/GlobalCursor";
import { defaultOgImage, siteUrl } from "@/lib/metadata";

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-cormorant",
  display: "swap",
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-dm-sans",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title: "María's Clothing | Moda seleccionada",
  description: "Descubre prendas únicas, vestidos y piezas seleccionadas de María's Clothing en Costa Rica.",
  openGraph: {
    title: "María's Clothing | Moda seleccionada",
    description: "Prendas únicas y piezas seleccionadas en Costa Rica.",
    siteName: "María's Clothing",
    locale: "es_CR",
    type: "website",
    images: [{ url: defaultOgImage, width: 1200, height: 630, alt: "María's Clothing" }],
  },
  twitter: {
    card: "summary_large_image",
  },
};

export const viewport: Viewport = {
  themeColor: "#FDF7E7",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className={`${cormorant.variable} ${dmSans.variable}`}>
      <body className="antialiased">
        <GlobalCursor />
        {children}
      </body>
    </html>
  );
}
