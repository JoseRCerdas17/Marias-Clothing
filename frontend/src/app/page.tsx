import Header from "@/components/Header";
import HomeClient from "./HomeClient";
import { getCategories, getProducts, getUpcomingProducts, Category } from "@/lib/api";
import { sortPublicProducts } from "@/lib/catalog";
import { siteUrl } from "@/lib/metadata";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [productsResult, upcomingResult, categoriesResult] = await Promise.allSettled([
    getProducts(),
    getUpcomingProducts(),
    getCategories(),
  ]);

  if (productsResult.status === "rejected") {
    console.error("Failed to fetch homepage products", productsResult.reason);
  }
  if (upcomingResult.status === "rejected") {
    console.error("Failed to fetch upcoming products", upcomingResult.reason);
  }
  if (categoriesResult.status === "rejected") {
    console.error("Failed to fetch homepage categories", categoriesResult.reason);
  }

  const products = productsResult.status === "fulfilled" ? productsResult.value : [];
  const upcomingProducts = upcomingResult.status === "fulfilled" ? upcomingResult.value.slice(0, 3) : [];
  const categories: Category[] = categoriesResult.status === "fulfilled" ? categoriesResult.value : [];
  const publicProducts = sortPublicProducts(products);
  const availableProducts = publicProducts.filter((product) => !product.is_sold);
  const displayProducts = (availableProducts.length > 0 ? availableProducts : publicProducts).slice(0, 4);

  return (
    <main className="bg-carbon-canvas min-h-screen pb-16 md:pb-0">
      <Header />
      <HomeClient
        products={displayProducts}
        upcomingProducts={upcomingProducts}
        hasAvailableProducts={availableProducts.length > 0}
        categories={categories}
        siteOrigin={siteUrl.toString()}
      />
    </main>
  );
}
