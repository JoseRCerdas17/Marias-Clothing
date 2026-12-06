import Header from "@/components/Header";
import ProductFilters from "@/components/ProductFilters";
import { getProducts } from "@/lib/api";
import { sortPublicProducts } from "@/lib/catalog";

export const dynamic = "force-dynamic";

function SectionTitle({ label, title }: { label: string; title: string }) {
  return (
    <div className="text-center space-y-[12px] mb-[80px]">
      <p
        className="text-[21px] tracking-[-0.61px] text-ash-veil"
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

export default async function ProductsPage() {
  const products = sortPublicProducts(await getProducts());
  return (
    <main className="bg-carbon-canvas min-h-screen">
      <Header />

      <section className="pt-[140px] pb-[80px] px-6">
        <div className="max-w-[1200px] mx-auto">
          <SectionTitle label="Todos" title="Colección" />

          {products.length === 0 ? (
            <div className="text-center py-[80px]">
              <p
                className="text-[15px] tracking-[-0.30px] text-iron-gray"
                style={{ fontWeight: 400 }}
              >
                No hay productos disponibles en este momento.
              </p>
            </div>
          ) : <ProductFilters products={products} />}
        </div>
      </section>
    </main>
  );
}
