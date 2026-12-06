import Header from "@/components/Header";
import HomeClient from "./HomeClient";
import { getProducts, getUpcomingProducts } from "@/lib/api";
import { sortPublicProducts } from "@/lib/catalog";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [productsResult, upcomingResult] = await Promise.allSettled([
    getProducts(),
    getUpcomingProducts(),
  ]);

  if (productsResult.status === "rejected") {
    console.error("Failed to fetch homepage products", productsResult.reason);
  }
  if (upcomingResult.status === "rejected") {
    console.error("Failed to fetch upcoming products", upcomingResult.reason);
  }

  const products = productsResult.status === "fulfilled" ? productsResult.value : [];
  const upcomingProducts = upcomingResult.status === "fulfilled" ? upcomingResult.value.slice(0, 3) : [];
  const publicProducts = sortPublicProducts(products);
  const availableProducts = publicProducts.filter((product) => !product.is_sold);
  const displayProducts = (availableProducts.length > 0 ? availableProducts : publicProducts).slice(0, 4);
  const newArrivalProducts = publicProducts
    .filter((product) => !displayProducts.some((featured) => featured.id === product.id))
    .slice(0, 4);

  return (
    <main className="bg-carbon-canvas min-h-screen pb-16 md:pb-0">
      <Header />
      <HomeClient
        products={displayProducts}
        allProducts={newArrivalProducts}
        upcomingProducts={upcomingProducts}
        hasAvailableProducts={availableProducts.length > 0}
      />
    </main>
  );
}
