'use client';

import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import ProductImage from "@/components/ProductImage";
import { Category, Product, UpcomingProduct } from "@/lib/api";
import { formatAdminDate, formatPrice } from "@/lib/format";
import AdminShell from "@/components/admin/AdminShell";
import { AdminSection } from "@/components/admin/AdminNavigation";
import FinanceScreen from "@/components/admin/FinanceScreen";
import RafflesScreen from "@/components/admin/RafflesScreen";
import InventoryScreen, { AdminProduct as InventoryProduct, Filter as InventoryFilter } from "@/components/admin/InventoryScreen";
import ProductImagesField, { ProductImagesFieldHandle } from "@/components/admin/ProductImagesField";

const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");

const welcomeMessages = [
  "Hola bella",
  "Hola guapa",
  "Te amo",
  "Te amo demasiado",
  "Mi princesa",
  "Mi reina",
  "Mi amor bonito",
  "Hola mi vida",
  "Mi cielo",
  "Mi corazón",
];

interface ProductFormState {
  name: string;
  description: string;
  price: string;
  cost_price: string;
  category_id: string;
  images: string;
  sizes: string;
  colors: string;
  availability_note: string;
  is_featured: boolean;
  is_sold: boolean;
  is_active: boolean;
}

interface UpcomingFormState {
  name: string;
  description: string;
  images: string;
  category_id: string;
  price: string;
  expected_arrival_date: string;
  is_published: boolean;
}

const emptyForm: ProductFormState = {
  name: "",
  description: "",
  price: "",
  cost_price: "",
  category_id: "",
  images: "",
  sizes: "",
  colors: "",
  availability_note: "",
  is_featured: false,
  is_sold: false,
  is_active: true,
};

const emptyUpcomingForm: UpcomingFormState = {
  name: "",
  description: "",
  images: "",
  category_id: "",
  price: "",
  expected_arrival_date: "",
  is_published: true,
};

function parseList(value: string) {
  return value
    .split(/[\n,]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function imageSrc(image?: string) {
  if (!image) return "";
  return image.startsWith("/product-images/") ? `${API_URL}${image}` : image;
}

function costaRicaDate() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica" }).format(new Date());
}

type StatsPeriod = "hoy" | "semana" | "mes" | "rango";

interface ProductStats {
  published_count: number;
  sold_count: number;
  sold_without_date_count: number;
  available_now: number;
  reserved_now: number;
  upcoming_count: number;
}

function randomWelcomeMessage() {
  return welcomeMessages[Math.floor(Math.random() * welcomeMessages.length)];
}

export default function AdminPage() {
  const [token, setToken] = useState("");
  const [tokenInput, setTokenInput] = useState("");
  const [products, setProducts] = useState<(Product & InventoryProduct)[]>([]);
  const [upcomingProducts, setUpcomingProducts] = useState<UpcomingProduct[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [form, setForm] = useState<ProductFormState>(emptyForm);
  const [upcomingForm, setUpcomingForm] = useState<UpcomingFormState>(emptyUpcomingForm);
  const [editingUpcomingId, setEditingUpcomingId] = useState<number | null>(null);
  const [priceDrafts, setPriceDrafts] = useState<Record<number, string>>({});
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [uploadingImage, setUploadingImage] = useState<"product" | "upcoming" | `product-${number}` | `upcoming-${number}` | null>(null);
  const [activeSection, setActiveSection] = useState<AdminSection>("products");
  const [statsPeriod, setStatsPeriod] = useState<StatsPeriod>("mes");
  const [statsFrom, setStatsFrom] = useState(costaRicaDate());
  const [statsTo, setStatsTo] = useState(costaRicaDate());
  const [productStats, setProductStats] = useState<ProductStats | null>(null);
  const [inventoryFilter, setInventoryFilter] = useState<InventoryFilter>("all");
  const [showWelcome, setShowWelcome] = useState(true);
  const [welcomeMessage, setWelcomeMessage] = useState(welcomeMessages[0]);
  const [savingProduct, setSavingProduct] = useState(false);
  const [createSaveError, setCreateSaveError] = useState("");
  const [createImagesKey, setCreateImagesKey] = useState(0);
  const [productImageErrors, setProductImageErrors] = useState<Record<number, string>>({});
  const [categoryFilter, setCategoryFilter] = useState<"all" | "uncategorized">("all");
  const [updatingCategory, setUpdatingCategory] = useState<{ productId: number; categoryId: number } | null>(null);
  const createImagesRef = useRef<ProductImagesFieldHandle>(null);
  const productImagesRefs = useRef<Record<number, ProductImagesFieldHandle | null>>({});

  const canonicalCategoryIds = new Set(categories.map((category) => category.id));
  const uncategorizedProducts = products.filter((product) => !product.category_id || !canonicalCategoryIds.has(product.category_id));
  const visibleAdminProducts = categoryFilter === "uncategorized" ? uncategorizedProducts : products;

  useEffect(() => {
    const initialTimer = window.setTimeout(() => {
      setWelcomeMessage(randomWelcomeMessage());
    }, 0);

    fetch(`${API_URL}/categories`)
      .then((res) => res.json())
      .then(setCategories)
      .catch(() => setCategories([]));

    return () => {
      window.clearTimeout(initialTimer);
    };
  }, []);

  function handleSessionInvalid() {
    window.localStorage.removeItem("marias-admin-token");
    setToken("");
    setTokenInput("");
    setActiveSection("products");
    setAuthLoading(false);
    setFeedback({ type: "error", message: "Tu sesión expiró o el token no es válido. Ingresa nuevamente." });
  }

  async function adminRequest<T>(path: string, options: RequestInit = {}, authToken = token): Promise<T> {
    const res = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`,
        ...options.headers,
      },
    });

    if (res.status === 401) {
      handleSessionInvalid();
      throw new Error("La sesión administrativa ya no es válida");
    }

    if (!res.ok) {
      const data = await res.json().catch(() => null);
      const detail = data?.detail;
      const message = typeof detail === "string" && detail.trim()
        ? detail
        : Array.isArray(detail) && detail[0]?.msg
          ? `Revisa los datos del producto e inténtalo de nuevo.`
          : "No se pudo completar la solicitud. Revisa los datos e inténtalo de nuevo.";
      throw new Error(message);
    }

    return res.json();
  }

  async function uploadImage(file: File, onProgress: (progress: number) => void = () => undefined) {
    const data = new FormData();
    data.append("file", file);
    return new Promise<{ image_url: string }>((resolve, reject) => {
      const request = new XMLHttpRequest();
      request.open("POST", `${API_URL}/admin/upload-image`);
      request.setRequestHeader("Authorization", `Bearer ${token}`);
      request.upload.onprogress = (event) => {
        if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
      };
      request.onerror = () => reject(new Error("No se pudo conectar para cargar la imagen"));
      request.ontimeout = () => reject(new Error("La carga de la imagen tardó demasiado. Inténtalo de nuevo."));
      request.onload = () => {
        const dataResponse = (() => { try { return JSON.parse(request.responseText); } catch { return null; } })();
        if (request.status === 401) {
          handleSessionInvalid();
          reject(new Error("La sesión administrativa ya no es válida"));
        } else if (request.status >= 200 && request.status < 300) {
          const imageUrl = dataResponse?.image_url;
          if (typeof imageUrl !== "string" || !imageUrl.trim() || imageUrl.startsWith("blob:")) {
            reject(new Error("No se recibió la dirección de la imagen subida. Inténtalo de nuevo."));
            return;
          }
          onProgress(100);
          resolve({ image_url: imageUrl });
        } else {
          const detail = dataResponse?.detail;
          reject(new Error(typeof detail === "string" && detail.trim() ? detail : `No se pudo cargar la imagen (${request.status})`));
        }
      };
      request.send(data);
    });
  }

  async function handleUpcomingImageUpload(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (files.length === 0) return;

    setUploadingImage("upcoming");
    setFeedback(null);

    try {
      const uploadedImages = await Promise.all(files.map((file) => uploadImage(file)));
      const imageUrls = uploadedImages.map((uploaded) => uploaded.image_url);
      setUpcomingForm((currentForm) => ({
        ...currentForm,
        images: currentForm.images ? `${currentForm.images.trim()}\n${imageUrls.join("\n")}` : imageUrls.join("\n"),
      }));
      setFeedback({ type: "success", message: files.length === 1 ? "Imagen cargada y agregada al próximo ingreso" : `${files.length} imágenes cargadas y agregadas al próximo ingreso` });
    } catch (error) {
      setFeedback({ type: "error", message: error instanceof Error ? error.message : "No se pudo cargar la imagen" });
    } finally {
      setUploadingImage(null);
    }
  }

  async function handleExistingUpcomingImageUpload(product: UpcomingProduct, event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (files.length === 0) return;

    setUploadingImage(`upcoming-${product.id}`);
    setFeedback(null);

    try {
      const uploadedImages = await Promise.all(files.map((file) => uploadImage(file)));
      const imageUrls = uploadedImages.map((uploaded) => uploaded.image_url);
      await adminRequest<UpcomingProduct>(`/api/upcoming-products/${product.id}`, {
        method: "PUT",
        body: JSON.stringify({ images: [...product.images, ...imageUrls] }),
      });
      setFeedback({ type: "success", message: files.length === 1 ? "Imagen agregada al próximo ingreso" : `${files.length} imágenes agregadas al próximo ingreso` });
      await loadUpcomingProducts();
    } catch (error) {
      setFeedback({ type: "error", message: error instanceof Error ? error.message : "No se pudo cargar la imagen" });
    } finally {
      setUploadingImage(null);
    }
  }

  async function removeUpcomingImage(product: UpcomingProduct, imageIndex: number) {
    const confirmed = window.confirm(`¿Quitar la imagen ${imageIndex + 1} de "${product.name}"?`);
    if (!confirmed) return;

    try {
      await adminRequest<UpcomingProduct>(`/api/upcoming-products/${product.id}`, {
        method: "PUT",
        body: JSON.stringify({ images: product.images.filter((_, index) => index !== imageIndex) }),
      });
      await loadUpcomingProducts();
      setFeedback({ type: "success", message: "Imagen eliminada del próximo ingreso" });
    } catch (error) {
      setFeedback({ type: "error", message: error instanceof Error ? error.message : "No se pudo eliminar la imagen" });
    }
  }

  async function loadProducts(authToken = token) {
    setLoading(true);
    setFeedback(null);

    try {
      const data = await adminRequest<(Product & InventoryProduct)[]>("/admin/products", {}, authToken);
      setProducts(data);
      setPriceDrafts(Object.fromEntries(data.map((product) => [product.id, String(product.price)])));
      await loadProductStats(authToken);
    } catch (error) {
      setFeedback({ type: "error", message: error instanceof Error ? error.message : "No se pudieron cargar los productos" });
    } finally {
      setLoading(false);
    }
  }

  async function loadProductStats(authToken = token) {
    try {
      const params = new URLSearchParams();
      if (statsPeriod === "rango") {
        params.set("from", statsFrom);
        params.set("to", statsTo);
      } else {
        params.set("period", statsPeriod);
      }
      const data = await adminRequest<ProductStats>(`/admin/products/stats?${params.toString()}`, {}, authToken);
      setProductStats(data);
    } catch {
      setProductStats(null);
    }
  }

  async function loadUpcomingProducts(authToken = token) {
    setLoading(true);
    setFeedback(null);

    try {
      const data = await adminRequest<UpcomingProduct[]>("/admin/upcoming-products", {}, authToken);
      setUpcomingProducts(data);
    } catch (error) {
      setFeedback({ type: "error", message: error instanceof Error ? error.message : "No se pudieron cargar los próximos ingresos" });
    } finally {
      setLoading(false);
    }
  }

  async function loadAdminData(authToken = token) {
    setLoading(true);
    setFeedback(null);

    try {
        const [productsData, upcomingData] = await Promise.all([
        adminRequest<(Product & InventoryProduct)[]>("/admin/products", {}, authToken),
        adminRequest<UpcomingProduct[]>("/admin/upcoming-products", {}, authToken),
      ]);
      setProducts(productsData);
      setPriceDrafts(Object.fromEntries(productsData.map((product) => [product.id, String(product.price)])));
      setUpcomingProducts(upcomingData);
    } catch (error) {
      setFeedback({ type: "error", message: error instanceof Error ? error.message : "No se pudo cargar el panel administrativo" });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const sessionTimer = window.setTimeout(() => {
      const storedToken = window.localStorage.getItem("marias-admin-token");
      if (!storedToken) {
        setAuthLoading(false);
        return;
      }
      setToken(storedToken);
      void loadAdminData(storedToken).finally(() => setAuthLoading(false));
    }, 0);

    return () => window.clearTimeout(sessionTimer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!token) return;
    void loadProductStats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, statsPeriod, statsFrom, statsTo]);

  function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextToken = tokenInput.trim();

    if (!nextToken) {
      setFeedback({ type: "error", message: "Se requiere el token administrativo" });
      return;
    }

    window.localStorage.setItem("marias-admin-token", nextToken);
    setToken(nextToken);
    setAuthLoading(true);
    void loadAdminData(nextToken).finally(() => setAuthLoading(false));
  }

  function handleLogout() {
    handleSessionInvalid();
    setFeedback(null);
    setProductStats(null);
    setProducts([]);
    setUpcomingProducts([]);
    setUpcomingForm(emptyUpcomingForm);
    setEditingUpcomingId(null);
  }

  async function handleAddProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingProduct) return;
    const price = Number(form.price);
    const costPrice = form.cost_price.trim() ? Number(form.cost_price) : null;

    if (!form.name.trim()) {
      setCreateSaveError("El nombre del producto es obligatorio");
      setFeedback({ type: "error", message: "El nombre del producto es obligatorio" });
      return;
    }

    if (!Number.isFinite(price) || price <= 0) {
      setCreateSaveError("El precio debe ser un número positivo");
      setFeedback({ type: "error", message: "El precio debe ser un número positivo" });
      return;
    }

    if (costPrice !== null && (!Number.isInteger(costPrice) || costPrice < 0)) {
      setCreateSaveError("El costo debe ser un entero mayor o igual que 0");
      setFeedback({ type: "error", message: "El costo debe ser un entero mayor o igual que 0" });
      return;
    }

    setSavingProduct(true);
    setCreateSaveError("");
    try {
      const imagesReady = createImagesRef.current ? await createImagesRef.current.uploadPending(async (file, onProgress) => (await uploadImage(file, onProgress)).image_url) : true;
      if (!imagesReady) {
        const message = "No se pudieron subir todas las fotos. Corrige o reintenta las imágenes marcadas con error antes de guardar. El producto no se guardó.";
        setCreateSaveError(message);
        setFeedback({ type: "error", message });
        return;
      }
      const items = createImagesRef.current?.getItems() || [];
      const imageUrls = items.map((item) => item.url);
      if (items.some((item) => item.file || !item.url || item.url.startsWith("blob:"))) {
        const message = "Una foto aún no terminó de subirse. Espera a que cargue o reinténtala antes de guardar. El producto no se guardó.";
        setCreateSaveError(message);
        setFeedback({ type: "error", message });
        return;
      }
      await adminRequest<Product>("/admin/products", {
        method: "POST",
        body: JSON.stringify({
          name: form.name.trim(),
          description: form.description.trim() || null,
          price,
          cost_price: costPrice,
          category_id: form.category_id ? Number(form.category_id) : null,
          images: imageUrls.length ? imageUrls : parseList(form.images),
          sizes: parseList(form.sizes),
          colors: parseList(form.colors),
          availability_note: form.availability_note.trim() || null,
          is_featured: form.is_featured,
          is_sold: form.is_sold,
          is_active: form.is_active,
        }),
      });

      setForm(emptyForm);
      setCreateImagesKey((current) => current + 1);
      setCreateSaveError("");
      setFeedback({ type: "success", message: "Producto agregado correctamente" });
      await loadProducts();
    } catch (error) {
      const message = error instanceof Error ? error.message : "No se pudo agregar el producto";
      setCreateSaveError(message);
      setFeedback({ type: "error", message });
    } finally {
      setSavingProduct(false);
    }
  }

  async function saveProductImages(product: Product) {
    const field = productImagesRefs.current[product.id];
    if (!field) return;
    setUploadingImage(`product-${product.id}`);
    setProductImageErrors((current) => ({ ...current, [product.id]: "" }));
    try {
      const imagesReady = await field.uploadPending(async (file, onProgress) => (await uploadImage(file, onProgress)).image_url);
      if (!imagesReady) {
        const message = "No se pudieron subir todas las fotos. Corrige o reintenta las imágenes marcadas con error. Las imágenes no se guardaron.";
        setProductImageErrors((current) => ({ ...current, [product.id]: message }));
        setFeedback({ type: "error", message });
        return;
      }
      const items = field.getItems();
      if (items.some((item) => item.file || !item.url || item.url.startsWith("blob:"))) {
        const message = "Una foto aún no terminó de subirse. Espera a que cargue o reinténtala antes de guardar. Las imágenes no se guardaron.";
        setProductImageErrors((current) => ({ ...current, [product.id]: message }));
        setFeedback({ type: "error", message });
        return;
      }
      const saved = await updateProduct(product.id, { images: items.map((item) => item.url) }, "Imágenes actualizadas correctamente");
      if (!saved) {
        setProductImageErrors((current) => ({ ...current, [product.id]: "No se pudieron guardar las imágenes. Revisa el mensaje y inténtalo de nuevo; tus fotos siguen aquí." }));
      }
    } finally {
      setUploadingImage(null);
    }
  }

  async function updateProduct(productId: number, payload: Record<string, unknown>, message: string): Promise<boolean> {
    try {
      await adminRequest<Product>(`/admin/products/${productId}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      await loadProducts();
      const product = products.find((item) => item.id === productId);
      const availabilityNotice = product?.is_sold && payload.is_sold === false
        ? " El ingreso de la venta anterior permanece registrado en Finanzas."
        : "";
      setFeedback({ type: "success", message: `${message}${availabilityNotice}` });
      return true;
    } catch (error) {
      setFeedback({ type: "error", message: error instanceof Error ? error.message : "No se pudo actualizar el producto" });
      return false;
    }
  }

  async function handleQuickCategory(product: Product, categoryId: number) {
    setUpdatingCategory({ productId: product.id, categoryId });
    try {
      await updateProduct(product.id, { category_id: categoryId }, "Categoría actualizada correctamente");
    } finally {
      setUpdatingCategory(null);
    }
  }

  async function handlePriceUpdate(product: Product) {
    const nextPrice = Number(priceDrafts[product.id]);

    if (!Number.isFinite(nextPrice) || nextPrice <= 0) {
      setFeedback({ type: "error", message: "El precio debe ser un número positivo" });
      return;
    }

    await updateProduct(product.id, { price: nextPrice }, "Precio actualizado correctamente");
  }

  async function handleDelete(product: Product) {
    const confirmed = window.confirm(`¿Retirar "${product.name}" del catálogo?`);
    if (!confirmed) return;

    try {
      await adminRequest<Product>(`/admin/products/${product.id}`, { method: "DELETE" });
      setFeedback({ type: "success", message: "Producto retirado del catálogo" });
      await loadProducts();
    } catch (error) {
      setFeedback({ type: "error", message: error instanceof Error ? error.message : "No se pudo eliminar el producto" });
    }
  }

  function editUpcomingProduct(product: UpcomingProduct) {
    setEditingUpcomingId(product.id);
    setUpcomingForm({
      name: product.name,
      description: product.description || "",
      images: product.images.join("\n"),
      category_id: product.category_id ? String(product.category_id) : "",
      price: product.price ? String(product.price) : "",
      expected_arrival_date: product.expected_arrival_date || "",
      is_published: product.is_published,
    });
  }

  function cancelUpcomingEdit() {
    setEditingUpcomingId(null);
    setUpcomingForm(emptyUpcomingForm);
  }

  async function handleSaveUpcomingProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const price = upcomingForm.price.trim() ? Number(upcomingForm.price) : null;

    if (!upcomingForm.name.trim()) {
      setFeedback({ type: "error", message: "El nombre del próximo ingreso es obligatorio" });
      return;
    }

    if (price !== null && (!Number.isFinite(price) || price <= 0)) {
      setFeedback({ type: "error", message: "El precio debe ser un número positivo" });
      return;
    }

    const payload = {
      name: upcomingForm.name.trim(),
      description: upcomingForm.description.trim() || null,
      images: parseList(upcomingForm.images),
      category_id: upcomingForm.category_id ? Number(upcomingForm.category_id) : null,
      price,
      expected_arrival_date: upcomingForm.expected_arrival_date || null,
      is_published: upcomingForm.is_published,
    };

    try {
      if (editingUpcomingId) {
        await adminRequest<UpcomingProduct>(`/api/upcoming-products/${editingUpcomingId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setFeedback({ type: "success", message: "Próximo ingreso actualizado correctamente" });
      } else {
        await adminRequest<UpcomingProduct>("/api/upcoming-products", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setFeedback({ type: "success", message: "Próximo ingreso agregado correctamente" });
      }

      cancelUpcomingEdit();
      await loadUpcomingProducts();
    } catch (error) {
      setFeedback({ type: "error", message: error instanceof Error ? error.message : "No se pudo guardar el próximo ingreso" });
    }
  }

  async function toggleUpcomingPublished(product: UpcomingProduct) {
    try {
      await adminRequest<UpcomingProduct>(`/api/upcoming-products/${product.id}`, {
        method: "PUT",
        body: JSON.stringify({ is_published: !product.is_published }),
      });
      setFeedback({ type: "success", message: product.is_published ? "Próximo ingreso oculto" : "Próximo ingreso publicado" });
      await loadUpcomingProducts();
    } catch (error) {
      setFeedback({ type: "error", message: error instanceof Error ? error.message : "No se pudo actualizar el próximo ingreso" });
    }
  }

  async function deleteUpcomingProduct(product: UpcomingProduct) {
    const confirmed = window.confirm(`¿Eliminar "${product.name}" de los próximos ingresos?`);
    if (!confirmed) return;

    try {
      await adminRequest<UpcomingProduct>(`/api/upcoming-products/${product.id}`, { method: "DELETE" });
      setFeedback({ type: "success", message: "Próximo ingreso eliminado" });
      if (editingUpcomingId === product.id) cancelUpcomingEdit();
      await loadUpcomingProducts();
    } catch (error) {
      setFeedback({ type: "error", message: error instanceof Error ? error.message : "No se pudo eliminar el próximo ingreso" });
    }
  }

  return (
    <AdminShell activeSection={activeSection} onSectionChange={(section) => { setActiveSection(section); if (section !== "inventory") setInventoryFilter("all"); }}>
    <main className="relative min-h-screen overflow-hidden bg-carbon-canvas px-5 py-8 text-bone-white md:px-8 md:py-12">
      <div className="pointer-events-none absolute inset-0 gradient-mesh opacity-80" />
      <div className="pointer-events-none absolute left-1/2 top-0 h-[420px] w-[420px] -translate-x-1/2 rounded-full bg-gold-accent/10 blur-[140px]" />

      {showWelcome && !authLoading && token && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-ink/70 px-5 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-[560px] overflow-hidden rounded-[32px] border border-line bg-carbon-canvas/95 px-8 py-10 text-center shadow-[0_30px_120px_rgba(0,0,0,0.65)] animate-scale-in md:px-12 md:py-14">
            <button
              className="absolute right-5 top-5 flex h-10 w-10 items-center justify-center rounded-full border border-line text-smoke transition-all duration-300 hover:border-accent-dark/60 hover:text-accent-dark"
              onClick={() => setShowWelcome(false)}
              aria-label="Cerrar mensaje de bienvenida"
            >
              ×
            </button>
            <div className="mx-auto mb-7 flex h-16 w-16 items-center justify-center rounded-full border border-accent-dark/30 bg-gold-accent/10 text-[28px] text-accent-dark">
              ♥
            </div>
            <p className="text-[13px] uppercase tracking-[0.28em] text-accent-dark">Bienvenida</p>
            <h2 className="mt-4 text-[48px] tracking-[-2.35px] text-ink md:text-[64px]" style={{ fontFamily: "var(--font-cormorant)", lineHeight: 0.9 }}>
              {welcomeMessage}
            </h2>
            <p className="mx-auto mt-5 max-w-[360px] text-[15px] leading-relaxed text-iron-gray">
              Tu panel está listo para cuidar cada pieza del catálogo con amor.
            </p>
            <button
              className="mt-8 rounded-full bg-accent px-8 py-4 text-[14px] font-medium text-ink transition-all duration-300 hover:bg-gold-accent hover:text-ink hover:shadow-[0_12px_40px_rgba(168,50,111,0.25)] active:scale-[0.98]"
              onClick={() => setShowWelcome(false)}
            >
              Continuar
            </button>
          </div>
        </div>
      )}

      <div className="relative z-10 mx-auto max-w-[1240px] space-y-8">
        <header className="glass rounded-[30px] px-6 py-7 md:px-8 md:py-8">
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-[12px] uppercase tracking-[0.28em] text-accent-dark">Panel de administración</p>
            <h1 className="mt-3 text-[44px] tracking-[-2.35px] md:text-[58px]" style={{ fontFamily: "var(--font-cormorant)", lineHeight: 0.92 }}>
              Gestión de productos
            </h1>
            <p className="mt-4 max-w-[560px] text-[15px] leading-relaxed text-iron-gray">
              Un espacio tranquilo para editar precios, disponibilidad y piezas nuevas del catálogo.
            </p>
          </div>

          {token && (
            <button className="rounded-full border border-line px-5 py-3 text-[13px] text-smoke transition-all duration-300 hover:border-accent-dark/50 hover:text-accent-dark" onClick={handleLogout}>
              Cerrar sesión
            </button>
          )}
          </div>

          {token && (
            <div className="mt-8">
              <div className="flex flex-wrap gap-2">
                {(["hoy", "semana", "mes", "rango"] as StatsPeriod[]).map((item) => <button key={item} type="button" onClick={() => setStatsPeriod(item)} className={`min-h-11 rounded-full px-5 py-3 text-[13px] capitalize ${statsPeriod === item ? "bg-accent text-ink" : "border border-line text-smoke hover:border-accent-dark/50 hover:text-accent-dark"}`}>{item === "rango" ? "Rango" : item}</button>)}
              </div>
              {statsPeriod === "rango" && <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2"><label className="text-[12px] text-iron-gray">Desde<input className="admin-input mt-2 min-h-11 w-full" type="date" value={statsFrom} onChange={(event) => setStatsFrom(event.target.value)} /></label><label className="text-[12px] text-iron-gray">Hasta<input className="admin-input mt-2 min-h-11 w-full" type="date" value={statsTo} onChange={(event) => setStatsTo(event.target.value)} /></label></div>}
              <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-5">
                <div className="rounded-[20px] border border-line bg-surface/70 p-4">
                  <p className="text-[11px] uppercase tracking-[0.18em] text-iron-gray">Publicadas</p>
                  <p className="mt-1 text-[24px] tracking-[-0.78px] text-ink">{productStats?.published_count ?? 0}</p>
                </div>
                <div className="rounded-[20px] border border-line bg-surface/70 p-4">
                  <p className="text-[11px] uppercase tracking-[0.18em] text-iron-gray">Vendidas</p>
                  <p className="mt-1 text-[24px] tracking-[-0.78px] text-accent-dark">{productStats?.sold_count ?? 0}</p>
                </div>
                <div className="rounded-[20px] border border-line bg-surface/70 p-4">
                  <p className="text-[11px] uppercase tracking-[0.18em] text-iron-gray">Disponibles ahora</p>
                  <p className="mt-1 text-[24px] tracking-[-0.78px] text-ink">{productStats?.available_now ?? 0}</p>
                </div>
                <div className="rounded-[20px] border border-line bg-surface/70 p-4">
                  <p className="text-[11px] uppercase tracking-[0.18em] text-iron-gray">Apartadas ahora</p>
                  <p className="mt-1 text-[24px] tracking-[-0.78px] text-amber-800">{productStats?.reserved_now ?? 0}</p>
                </div>
                <div className="rounded-[20px] border border-line bg-surface/70 p-4">
                  <p className="text-[11px] uppercase tracking-[0.18em] text-iron-gray">Próximamente</p>
                  <p className="mt-1 text-[24px] tracking-[-0.78px] text-accent-dark">{productStats?.upcoming_count ?? 0}</p>
                </div>
              </div>
              <button type="button" onClick={() => { setInventoryFilter("no_date"); setActiveSection("inventory"); }} className="mt-3 text-left text-[12px] text-iron-gray underline decoration-line underline-offset-4 transition-colors hover:text-accent-dark">{productStats?.sold_without_date_count ?? 0} vendidas sin fecha (anteriores al registro)</button>
            </div>
          )}
        </header>

        {authLoading ? (
          <section className="glass mx-auto max-w-[540px] rounded-[28px] p-7 text-center shadow-[0_24px_80px_rgba(0,0,0,0.28)] md:p-8">
            <p className="text-[15px] text-iron-gray">Verificando tu sesión...</p>
          </section>
        ) : !token ? (
          <section className="glass mx-auto max-w-[540px] rounded-[28px] p-7 shadow-[0_24px_80px_rgba(0,0,0,0.28)] md:p-8">
            <h2 className="text-[30px] tracking-[-0.78px]" style={{ fontFamily: "var(--font-cormorant)" }}>Acceso protegido</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-iron-gray">Ingresa el token administrativo configurado en el backend.</p>
            <form className="mt-6 space-y-4" onSubmit={handleLogin}>
              <input
                className="admin-input w-full"
                type="password"
                value={tokenInput}
                onChange={(event) => setTokenInput(event.target.value)}
                placeholder="Token administrativo"
              />
              <button className="rounded-full bg-accent px-7 py-3.5 text-[14px] font-medium text-ink transition-all duration-300 hover:bg-gold-accent hover:text-ink hover:shadow-[0_12px_40px_rgba(168,50,111,0.2)] active:scale-[0.98]">
              Entrar al panel
              </button>
            </form>
          </section>
        ) : (
          <>
            {feedback && (
              <div className={`rounded-[18px] border px-5 py-4 text-[14px] shadow-[0_18px_50px_rgba(0,0,0,0.18)] ${feedback.type === "success" ? "border-accent-dark/50 bg-gold-accent/5 text-accent-dark" : "border-red-500/50 bg-red-400/5 text-red-700"}`}>
                {feedback.message}
              </div>
            )}

             {activeSection === "products" ? (
              <>

            <section className="glass rounded-[30px] p-6 shadow-[0_24px_80px_rgba(0,0,0,0.2)] md:p-8">
              <div className="flex flex-col gap-2">
                 <p className="text-[11px] uppercase tracking-[0.2em] text-accent-dark">Crear</p>
                 <h2 className="text-[34px] tracking-[-1.16px]" style={{ fontFamily: "var(--font-cormorant)" }}>Agregar producto</h2>
              </div>
              <form className="mt-7 grid gap-4 md:grid-cols-2" onSubmit={handleAddProduct}>
                 <input className="admin-input" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Nombre *" />
                 <input className="admin-input" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} placeholder="Precio *" type="number" min="1" step="1" />
                 <input className="admin-input" value={form.cost_price ?? ""} onChange={(event) => setForm({ ...form, cost_price: event.target.value })} placeholder="Costo (opcional)" type="number" min="0" step="1" />
                 <select required className="admin-input" value={form.category_id} onChange={(event) => setForm({ ...form, category_id: event.target.value })}>
                    <option value="" disabled>Selecciona una categoría</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>{category.name}</option>
                  ))}
                </select>
                 <input className="admin-input" value={form.availability_note} onChange={(event) => setForm({ ...form, availability_note: event.target.value })} placeholder="Nota de disponibilidad" />
                 <textarea className="admin-input min-h-[110px] md:col-span-2" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Descripción" />
                 <ProductImagesField key={createImagesKey} ref={createImagesRef} />
                 <textarea className="admin-input min-h-[90px]" value={form.sizes} onChange={(event) => setForm({ ...form, sizes: event.target.value })} placeholder="Tallas, separadas por coma o línea" />
                 <textarea className="admin-input min-h-[90px]" value={form.colors} onChange={(event) => setForm({ ...form, colors: event.target.value })} placeholder="Colores, separados por coma o línea" />

                <div className="flex flex-wrap gap-4 md:col-span-2">
                  {["is_featured", "is_sold", "is_active"].map((field) => (
                    <label key={field} className="flex items-center gap-2 text-[14px] text-smoke">
                      <input
                        type="checkbox"
                        checked={Boolean(form[field as keyof ProductFormState])}
                        onChange={(event) => setForm({ ...form, [field]: event.target.checked })}
                      />
                      {field.replace("is_", "").replace("_", " ")}
                    </label>
                  ))}
                </div>

                 {createSaveError && <p role="alert" className="rounded-2xl border border-red-500/50 bg-red-400/10 px-4 py-3 text-[13px] leading-relaxed text-red-700 md:col-span-2">{createSaveError}</p>}
                 <button disabled={savingProduct} className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 min-h-12 w-full rounded-full bg-accent px-7 py-3.5 text-[14px] font-medium text-ink shadow-[0_8px_30px_rgba(0,0,0,0.35)] transition-all duration-300 hover:bg-gold-accent hover:text-ink hover:shadow-[0_12px_40px_rgba(168,50,111,0.2)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 md:static md:w-fit md:shadow-none md:col-span-2">
                    {savingProduct ? "Guardando..." : "Agregar producto"}
                </button>
              </form>
            </section>

            <section className="space-y-4">
               <div className="flex items-center justify-between">
                <div>
                   <p className="text-[11px] uppercase tracking-[0.2em] text-accent-dark">Catálogo</p>
                   <h2 className="mt-1 text-[34px] tracking-[-1.16px]" style={{ fontFamily: "var(--font-cormorant)" }}>Productos</h2>
                </div>
                <button className="rounded-full border border-line px-5 py-3 text-[13px] text-smoke transition-all duration-300 hover:border-accent-dark/50 hover:text-accent-dark disabled:opacity-50" onClick={() => loadProducts()} disabled={loading}>
                   {loading ? "Cargando..." : "Actualizar"}
                 </button>
               </div>

               <div className="flex flex-col gap-3 rounded-2xl border border-accent-dark/25 bg-gold-accent/5 p-4 sm:flex-row sm:items-center sm:justify-between">
                 <p className="text-[13px] text-accent-dark">{uncategorizedProducts.length} {uncategorizedProducts.length === 1 ? "producto sin categoría" : "productos sin categoría"}</p>
                 <div className="flex gap-2">
                   <button type="button" className={`min-h-11 rounded-full px-4 text-[12px] ${categoryFilter === "all" ? "bg-accent text-ink" : "border border-line text-smoke"}`} onClick={() => setCategoryFilter("all")}>Todos</button>
                   <button type="button" className={`min-h-11 rounded-full px-4 text-[12px] ${categoryFilter === "uncategorized" ? "bg-gold-accent text-ink" : "border border-line text-smoke"}`} onClick={() => setCategoryFilter("uncategorized")}>Sin categoría</button>
                 </div>
               </div>

               <div className="grid gap-4">
                 {visibleAdminProducts.map((product) => (
                  <article key={product.id} className={`glass group grid gap-5 rounded-[24px] p-4 transition-all duration-300 hover:border-line hover:bg-surface/[0.045] hover:shadow-[0_24px_80px_rgba(0,0,0,0.24)] md:grid-cols-[112px_1fr_auto] ${!product.is_active ? "opacity-50" : ""}`}>
                    <div className="relative h-[138px] overflow-hidden rounded-[16px] bg-line/5 md:h-[132px]">
                      <ProductImage
                        src={imageSrc(product.images[0]) || null}
                        alt={product.name}
                        className="object-cover"
                      />
                    </div>
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-[20px] tracking-[-0.02em] text-ink" style={{ fontFamily: "var(--font-cormorant)" }}>{product.name}</h3>
                       {product.is_sold && <span className="rounded-full bg-ink px-2.5 py-1 text-[10px] uppercase tracking-[0.15em] text-cream">Vendido</span>}
                       {!product.is_active && <span className="rounded-full bg-line/10 px-2.5 py-1 text-[10px] uppercase tracking-[0.15em] text-smoke">Retirado</span>}
                      </div>
                       <p className="text-[14px] text-smoke">{product.category_id && canonicalCategoryIds.has(product.category_id) ? product.category_name : "Sin categoría"} · {formatPrice(product.price)}</p>
                       {(!product.category_id || !canonicalCategoryIds.has(product.category_id)) && <p className="text-[12px] text-amber-800">Reasigna este producto a una categoría canónica.</p>}
                       <div className="flex flex-wrap gap-2 pt-1">
                         {categories.map((category) => (
                           <button key={category.id} type="button" className={`min-h-11 rounded-full border px-3 text-[11px] transition-colors disabled:opacity-50 ${product.category_id === category.id ? "border-accent-dark bg-gold-accent/15 text-accent-dark" : "border-line text-smoke hover:border-accent-dark/50 hover:text-accent-dark"}`} onClick={() => void handleQuickCategory(product, category.id)} disabled={updatingCategory !== null}>
                             {updatingCategory?.productId === product.id && updatingCategory.categoryId === category.id ? "Guardando..." : category.name}
                           </button>
                         ))}
                       </div>
                      <p className="text-[13px] text-iron-gray">{product.images.length} {product.images.length === 1 ? "imagen" : "imágenes"}</p>
                      {!product.is_sold && !product.is_reserved && product.availability_note && <p className="text-[13px] text-accent-dark">{product.availability_note}</p>}
                       <ProductImagesField key={`${product.id}:${product.images.join("|")}`} ref={(field) => { productImagesRefs.current[product.id] = field; }} initialImages={product.images} resolveUrl={imageSrc} />
                    </div>
                    <div className="flex flex-col gap-2 md:min-w-[230px]">
                      <div className="flex gap-2">
                        <input
                          className="admin-input min-w-0 flex-1"
                          value={priceDrafts[product.id] || ""}
                          onChange={(event) => setPriceDrafts({ ...priceDrafts, [product.id]: event.target.value })}
                          type="number"
                          min="1"
                        />
                       <button className="rounded-full bg-accent px-4 py-2 text-[13px] text-ink transition-all duration-300 hover:bg-gold-accent hover:text-ink" onClick={() => handlePriceUpdate(product)}>
                           Guardar
                        </button>
                      </div>
                      <button className="rounded-full border border-line px-4 py-2 text-[13px] text-smoke transition-all duration-300 hover:border-accent-dark/50 hover:text-accent-dark" onClick={() => updateProduct(product.id, { is_sold: !product.is_sold }, product.is_sold ? "Product marked available" : "Product marked sold") }>
                         {product.is_sold ? "Marcar disponible" : "Marcar vendido"}
                      </button>
                       <button type="button" className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 min-h-11 rounded-full bg-accent px-4 py-2 text-[13px] text-ink shadow-[0_8px_30px_rgba(0,0,0,0.35)] transition-all duration-300 hover:bg-gold-accent disabled:opacity-50 md:static md:shadow-none" onClick={() => void saveProductImages(product)} disabled={uploadingImage !== null}>
                         {uploadingImage === `product-${product.id}` ? "Guardando imágenes..." : "Guardar imágenes"}
                       </button>
                       {productImageErrors[product.id] && <p role="alert" className="rounded-xl border border-red-500/50 bg-red-400/10 px-3 py-2 text-[12px] leading-relaxed text-red-700">{productImageErrors[product.id]}</p>}
                      <button className="rounded-full border border-red-500/30 px-4 py-2 text-[13px] text-red-700 transition-all duration-300 hover:border-red-300/70 hover:text-red-800 disabled:cursor-not-allowed disabled:opacity-40" onClick={() => handleDelete(product)} disabled={!product.is_active}>
                         Eliminar
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
              </>
             ) : activeSection === "upcoming" ? (
              <>
                <section className="glass rounded-[30px] p-6 shadow-[0_24px_80px_rgba(0,0,0,0.2)] md:p-8">
                  <div className="flex flex-col gap-2">
                    <p className="text-[11px] uppercase tracking-[0.2em] text-accent-dark">Próximamente</p>
                    <h2 className="text-[34px] tracking-[-1.16px]" style={{ fontFamily: "var(--font-cormorant)" }}>
                      {editingUpcomingId ? "Editar próximo ingreso" : "Agregar próximo ingreso"}
                    </h2>
                  </div>
                  <form className="mt-7 grid gap-4 md:grid-cols-2" onSubmit={handleSaveUpcomingProduct}>
                    <input className="admin-input" value={upcomingForm.name} onChange={(event) => setUpcomingForm({ ...upcomingForm, name: event.target.value })} placeholder="Nombre *" />
                    <input className="admin-input" value={upcomingForm.price} onChange={(event) => setUpcomingForm({ ...upcomingForm, price: event.target.value })} placeholder="Precio (opcional)" type="number" min="1" step="1" />
                     <select required className="admin-input" value={upcomingForm.category_id} onChange={(event) => setUpcomingForm({ ...upcomingForm, category_id: event.target.value })}>
                       <option value="" disabled>Selecciona una categoría</option>
                      {categories.map((category) => (
                        <option key={category.id} value={category.id}>{category.name}</option>
                      ))}
                    </select>
                    <input className="admin-input" value={upcomingForm.expected_arrival_date} onChange={(event) => setUpcomingForm({ ...upcomingForm, expected_arrival_date: event.target.value })} type="date" aria-label="Fecha estimada de llegada (opcional)" />
                    <textarea className="admin-input min-h-[110px] md:col-span-2" value={upcomingForm.description} onChange={(event) => setUpcomingForm({ ...upcomingForm, description: event.target.value })} placeholder="Descripción" />
                    <div className="space-y-3 md:col-span-2">
                      <textarea className="admin-input min-h-[90px] w-full" value={upcomingForm.images} onChange={(event) => setUpcomingForm({ ...upcomingForm, images: event.target.value })} placeholder="URLs de imágenes o /product-images/archivo.jpeg, una por línea" />
                      <label className="flex cursor-pointer items-center justify-center rounded-full border border-line px-5 py-3 text-[13px] text-smoke transition-all duration-300 hover:border-accent-dark/50 hover:text-accent-dark">
                        {uploadingImage === "upcoming" ? "Subiendo imágenes..." : "Subir una o más imágenes desde el teléfono o la PC"}
                        <input className="sr-only" type="file" accept="image/*" multiple onChange={handleUpcomingImageUpload} disabled={uploadingImage !== null} />
                      </label>
                    </div>

                    <label className="flex items-center gap-2 text-[14px] text-smoke md:col-span-2">
                      <input
                        type="checkbox"
                        checked={upcomingForm.is_published}
                        onChange={(event) => setUpcomingForm({ ...upcomingForm, is_published: event.target.checked })}
                      />
                      Publicado
                    </label>

                    <div className="flex flex-wrap gap-3 md:col-span-2">
                      <button className="w-fit rounded-full bg-accent px-7 py-3.5 text-[14px] font-medium text-ink transition-all duration-300 hover:bg-gold-accent hover:text-ink hover:shadow-[0_12px_40px_rgba(168,50,111,0.2)] active:scale-[0.98]">
                        {editingUpcomingId ? "Guardar cambios" : "Agregar próximo ingreso"}
                      </button>
                      {editingUpcomingId && (
                        <button type="button" className="rounded-full border border-line px-7 py-3.5 text-[14px] text-smoke transition-all duration-300 hover:border-accent-dark/50 hover:text-accent-dark" onClick={cancelUpcomingEdit}>
                          Cancelar edición
                        </button>
                      )}
                    </div>
                  </form>
                </section>

                <section className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[11px] uppercase tracking-[0.2em] text-accent-dark">Próximos ingresos</p>
                      <h2 className="mt-1 text-[34px] tracking-[-1.16px]" style={{ fontFamily: "var(--font-cormorant)" }}>Próximos ingresos</h2>
                    </div>
                    <button className="rounded-full border border-line px-5 py-3 text-[13px] text-smoke transition-all duration-300 hover:border-accent-dark/50 hover:text-accent-dark disabled:opacity-50" onClick={() => loadUpcomingProducts()} disabled={loading}>
                      {loading ? "Cargando..." : "Actualizar"}
                    </button>
                  </div>

                  <div className="grid gap-4">
                    {upcomingProducts.length === 0 ? (
                      <div className="glass rounded-[24px] p-8 text-center text-[14px] text-iron-gray">
                        Aún no hay próximos ingresos.
                      </div>
                    ) : (
                      upcomingProducts.map((product) => (
                        <article key={product.id} className={`glass group grid gap-5 rounded-[24px] p-4 transition-all duration-300 hover:border-line hover:bg-surface/[0.045] hover:shadow-[0_24px_80px_rgba(0,0,0,0.24)] md:grid-cols-[112px_1fr_auto] ${!product.is_published ? "opacity-55" : ""}`}>
                          <div className="relative h-[138px] overflow-hidden rounded-[16px] bg-line/5 md:h-[132px]">
                            <ProductImage
                              src={imageSrc(product.images[0]) || null}
                              alt={product.name}
                              className="object-cover"
                            />
                          </div>
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-[20px] tracking-[-0.02em] text-ink" style={{ fontFamily: "var(--font-cormorant)" }}>{product.name}</h3>
                              <span className="rounded-full bg-accent px-2.5 py-1 text-[10px] uppercase tracking-[0.15em] text-ink">Próximamente</span>
                              {!product.is_published && <span className="rounded-full bg-line/10 px-2.5 py-1 text-[10px] uppercase tracking-[0.15em] text-smoke">Oculto</span>}
                            </div>
                            <p className="text-[14px] text-smoke">{product.category_name || "Sin categoría"} · {formatAdminDate(product.expected_arrival_date)}</p>
                            <p className="text-[13px] text-accent-dark">{product.price ? formatPrice(product.price) : "Precio pendiente"}</p>
                            <p className="text-[13px] text-iron-gray">{product.images.length} {product.images.length === 1 ? "imagen" : "imágenes"}</p>
                            {product.images.length > 0 && (
                              <div className="flex flex-wrap gap-2 pt-1">
                                {product.images.map((image, index) => (
                                  <div key={`${image}-${index}`} className="relative h-14 w-11 overflow-hidden rounded-[8px] bg-line/5">
                                    <ProductImage src={imageSrc(image)} alt={`${product.name} imagen ${index + 1}`} className="object-cover" />
                                    <button type="button" className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-ink/80 text-[14px] text-cream hover:bg-red-600" onClick={() => removeUpcomingImage(product, index)} aria-label={`Quitar imagen ${index + 1}`}>
                                      ×
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="flex flex-col gap-2 md:min-w-[230px]">
                            <button className="rounded-full bg-accent px-4 py-2 text-[13px] text-ink transition-all duration-300 hover:bg-gold-accent hover:text-ink" onClick={() => editUpcomingProduct(product)}>
                              Editar
                            </button>
                            <label className="flex cursor-pointer items-center justify-center rounded-full border border-line px-4 py-2 text-[13px] text-smoke transition-all duration-300 hover:border-accent-dark/50 hover:text-accent-dark">
                              {uploadingImage === `upcoming-${product.id}` ? "Cargando..." : "Agregar imágenes"}
                              <input className="sr-only" type="file" accept="image/*" multiple onChange={(event) => handleExistingUpcomingImageUpload(product, event)} disabled={uploadingImage !== null} />
                            </label>
                            <button className="rounded-full border border-line px-4 py-2 text-[13px] text-smoke transition-all duration-300 hover:border-accent-dark/50 hover:text-accent-dark" onClick={() => toggleUpcomingPublished(product)}>
                              {product.is_published ? "Ocultar" : "Publicar"}
                            </button>
                            <button className="rounded-full border border-red-500/30 px-4 py-2 text-[13px] text-red-700 transition-all duration-300 hover:border-red-300/70 hover:text-red-800" onClick={() => deleteUpcomingProduct(product)}>
                              Eliminar
                            </button>
                          </div>
                        </article>
                      ))
                    )}
                  </div>
                </section>
              </>
             ) : activeSection === "inventory" ? (
               <InventoryScreen key={inventoryFilter} initialFilter={inventoryFilter} products={products} apiUrl={API_URL} token={token} onReload={() => loadProducts()} onUnauthorized={handleSessionInvalid} />
             ) : activeSection === "finance" ? (
               <FinanceScreen apiUrl={API_URL} token={token} onUnauthorized={handleSessionInvalid} />
             ) : activeSection === "raffles" ? (
               <RafflesScreen apiUrl={API_URL} token={token} onUnauthorized={handleSessionInvalid} onBack={() => setActiveSection("more")} />
             ) : (
               <section className="glass rounded-[30px] p-7 shadow-[0_24px_80px_rgba(0,0,0,0.2)] md:p-10">
                 <p className="text-[11px] uppercase tracking-[0.2em] text-accent-dark">Más</p>
                 <h2 className="mt-3 text-[34px] tracking-[-1.16px]" style={{ fontFamily: "var(--font-cormorant)" }}>
                    Más opciones
                 </h2>
                 <div className="mt-6 space-y-3">
                   <button type="button" onClick={() => setActiveSection("raffles")} className="flex min-h-11 w-full min-w-0 items-center justify-between gap-3 rounded-3xl border border-line bg-surface/70 p-5 text-left transition-all hover:border-accent-dark/40 hover:bg-surface/[0.05]">
                     <span className="min-w-0">
                       <span className="block break-words text-[22px] text-ink" style={{ fontFamily: "var(--font-cormorant)" }}>Sorteos</span>
                       <span className="mt-1 block break-words text-[13px] leading-relaxed text-iron-gray">Crea sorteos de Instagram, agrega participantes y elige ganadoras al azar.</span>
                     </span>
                     <span aria-hidden="true" className="shrink-0 text-accent-dark">→</span>
                   </button>
                   <button type="button" onClick={handleLogout} className="min-h-11 rounded-full border border-line px-6 py-3 text-[13px] text-smoke hover:border-accent-dark/50 hover:text-accent-dark">
                     Cerrar sesión
                   </button>
                 </div>
               </section>
             )}
           </>
         )}
       </div>
    </main>
    </AdminShell>
  );
}
