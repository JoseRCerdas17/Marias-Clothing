import { notFound } from "next/navigation";
import Header from "@/components/Header";
import PublicProductCard from "@/components/PublicProductCard";
import { getProducts, getCategories, Category } from "@/lib/api";
import { sortPublicProducts } from "@/lib/catalog";
import type { Metadata } from "next";
import { defaultOgImage, siteUrl } from "@/lib/metadata";
import { cache } from "react";

export const dynamic = "force-dynamic";

const getCachedCategories = cache(getCategories);

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const category = (await getCachedCategories()).find((item) => item.slug === slug);
  if (!category) return {};
  const title = `${category.name} | María's Clothing`;
  const description = `Descubre prendas seleccionadas de ${category.name} en María's Clothing.`;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      siteName: "María's Clothing",
      locale: "es_CR",
      type: "website",
      images: [{ url: defaultOgImage, width: 64, height: 64, alt: "María's Clothing" }],
    },
  };
}

function SectionTitle({ label, title }: { label: string; title: string }) {
  return (
    <div className="text-center space-y-[12px] mb-[80px]">
      <p
        className="text-[21px] tracking-[-0.61px] text-iron-gray"
        style={{ fontWeight: 400, lineHeight: 1.15 }}
      >
        {label}
      </p>
      <h2
        className="text-[53px] tracking-[-3.18px] text-white"
        style={{ fontWeight: 450, lineHeight: 0.8 }}
      >
        {title}
      </h2>
    </div>
  );
}

export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const categories = await getCachedCategories();
  const category = categories.find((c: Category) => c.slug === slug);

  if (!category) {
    notFound();
  }

  const products = sortPublicProducts(await getProducts({ category: slug }));

  return (
    <main className="bg-carbon-canvas min-h-screen">
      <Header />

      <section className="pt-[140px] pb-[80px] px-6">
        <div className="max-w-[1200px] mx-auto">
            <SectionTitle label="Categoría" title={category.name} />

          {products.length === 0 ? (
            <div className="text-center py-[80px]">
              <p
                className="text-[15px] tracking-[-0.30px] text-iron-gray"
                style={{ fontWeight: 400 }}
              >
                No hay productos disponibles en esta categoría.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-[18px] md:grid-cols-2 lg:grid-cols-4">
              {products.map((product, index) => <PublicProductCard key={product.id} product={product} siteOrigin={siteUrl.toString()} loading={index < 4 ? "eager" : "lazy"} />)}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
