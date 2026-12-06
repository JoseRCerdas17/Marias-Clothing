'use client';

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import ProductImage from "@/components/ProductImage";

export type ProductImageItem = {
  id: string;
  url: string;
  previewUrl: string;
  file?: File;
  state: "listo" | "pendiente" | "subiendo" | "error";
  progress: number;
  error?: string;
};

export type ProductImagesFieldHandle = {
  uploadPending: (upload: (file: File, onProgress: (progress: number) => void) => Promise<string>) => Promise<boolean>;
  retryFailed: () => Promise<boolean>;
  retryImage: (id: string) => Promise<boolean>;
  getItems: () => ProductImageItem[];
};

type Props = {
  initialImages?: string[];
  onChange?: (items: ProductImageItem[]) => void;
  maxImages?: number;
  resolveUrl?: (url: string) => string;
};

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_IMAGES = 8;

async function compressImage(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No se pudo preparar la imagen");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
  if (!blob) throw new Error("No se pudo comprimir la imagen");
  return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}.jpg`, { type: "image/jpeg" });
}

const ProductImagesField = forwardRef<ProductImagesFieldHandle, Props>(function ProductImagesField({ initialImages = [], onChange, maxImages = MAX_IMAGES, resolveUrl = (url) => url }, ref) {
  const [items, setItems] = useState<ProductImageItem[]>(() => initialImages.map((url, index) => ({ id: `saved-${index}-${url}`, url, previewUrl: resolveUrl(url), state: "listo", progress: 100 })));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [warning, setWarning] = useState("");
  const uploadRef = useRef<((file: File, onProgress: (progress: number) => void) => Promise<string>) | null>(null);
  const itemsRef = useRef(items);
  const objectUrls = useRef(new Set<string>());

  useEffect(() => {
    itemsRef.current = items;
    onChange?.(items);
  }, [items, onChange]);

  useEffect(() => () => {
    objectUrls.current.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const updateItems = useCallback((next: ProductImageItem[] | ((current: ProductImageItem[]) => ProductImageItem[])) => {
    setItems((current) => {
      const value = typeof next === "function" ? next(current) : next;
      itemsRef.current = value;
      return value;
    });
  }, []);

  function addFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files || []);
    event.target.value = "";
    setWarning("");
    const valid = selected.filter((file) => file.type.startsWith("image/") && file.size <= MAX_FILE_SIZE);
    const tooLarge = selected.filter((file) => file.type.startsWith("image/") && file.size > MAX_FILE_SIZE);
    const ignored = selected.filter((file) => !file.type.startsWith("image/"));
    const remaining = maxImages - itemsRef.current.length;
    const accepted = valid.slice(0, Math.max(0, remaining));
    const messages = [
      tooLarge.length ? "Cada imagen debe pesar máximo 10 MB." : "",
      ignored.length ? "Se ignoraron archivos que no son imágenes." : "",
      valid.length > accepted.length ? `Solo puedes tener ${maxImages} imágenes por producto.` : "",
    ].filter(Boolean);
    if (messages.length) setWarning(messages.join(" "));
    if (!accepted.length) return;
    const additions = accepted.map((file, index) => {
      const url = URL.createObjectURL(file);
      objectUrls.current.add(url);
      return { id: `new-${Date.now()}-${index}-${file.name}`, url, previewUrl: url, file, state: "pendiente" as const, progress: 0 };
    });
    updateItems((current) => [...current, ...additions]);
  }

  function move(index: number, direction: -1 | 1) {
    updateItems((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    setSelectedId(null);
  }

  function remove(index: number) {
    updateItems((current) => {
      const removed = current[index];
      if (removed?.url.startsWith("blob:")) {
        URL.revokeObjectURL(removed.url);
        objectUrls.current.delete(removed.url);
      }
      return current.filter((_, itemIndex) => itemIndex !== index);
    });
    setSelectedId(null);
  }

  function makeCover(index: number) {
    updateItems((current) => [current[index], ...current.filter((_, itemIndex) => itemIndex !== index)]);
    setSelectedId(null);
  }

  const runUploads = useCallback(async (upload: (file: File, onProgress: (progress: number) => void) => Promise<string>, onlyFailed = false, onlyId?: string) => {
    uploadRef.current = upload;
    const candidates = itemsRef.current.filter((item) => item.file && (!onlyFailed || item.state === "error") && (!onlyId || item.id === onlyId));
    if (!candidates.length) return true;
    let failed = false;
    let cursor = 0;
    async function worker() {
      while (cursor < candidates.length) {
        const item = candidates[cursor++];
        if (!item.file) continue;
        updateItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, state: "subiendo", progress: 1, error: undefined } : entry));
        try {
          let compressed: File;
          try {
            compressed = await compressImage(item.file);
          } catch {
            compressed = item.file;
            setWarning("No se pudo comprimir una imagen; se usará el archivo original.");
          }
          const uploadedUrl = await upload(compressed, (progress) => updateItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, progress } : entry)));
          updateItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, url: uploadedUrl, previewUrl: uploadedUrl, file: undefined, state: "listo", progress: 100, error: undefined } : entry));
        } catch (error) {
          failed = true;
          updateItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, state: "error", error: error instanceof Error ? error.message : "No se pudo cargar" } : entry));
        }
      }
    }
    await Promise.all([worker(), worker()]);
    return !failed;
  }, [updateItems]);

  useImperativeHandle(ref, () => ({
    uploadPending: (upload) => runUploads(upload),
    retryFailed: () => uploadRef.current ? runUploads(uploadRef.current, true) : Promise.resolve(false),
    retryImage: (id) => uploadRef.current ? runUploads(uploadRef.current, true, id) : Promise.resolve(false),
    getItems: () => itemsRef.current,
  }), [runUploads]);

  return (
    <div className="space-y-3 md:col-span-2">
      <label className="flex min-h-12 cursor-pointer items-center justify-center rounded-full border border-gold-accent/50 px-5 py-3 text-center text-[14px] text-gold-accent hover:bg-gold-accent/10">
        Agregar fotos
        <input className="sr-only" type="file" accept="image/*" multiple onChange={addFiles} />
      </label>
      {warning && <p className="text-[12px] leading-relaxed text-amber-300">{warning}</p>}
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {items.map((item, index) => (
          <button key={item.id} type="button" className="relative aspect-[3/4] overflow-hidden rounded-xl bg-white/5 text-left" onClick={() => setSelectedId(item.id)}>
            <ProductImage src={item.previewUrl || null} alt={`Imagen ${index + 1}`} className={`object-cover ${item.state === "error" ? "opacity-40" : ""}`} />
            {index === 0 && <span className="absolute left-1 top-1 rounded-full bg-gold-accent px-2 py-1 text-[9px] font-semibold uppercase text-black">Portada</span>}
            <span className="absolute bottom-1 left-1 right-1 rounded bg-black/75 px-1 py-1 text-center text-[10px] text-white">{item.state}{item.state === "subiendo" ? ` ${item.progress}%` : ""}</span>
          </button>
        ))}
      </div>
      {selectedId && (() => {
        const index = items.findIndex((item) => item.id === selectedId);
        const item = items[index];
        if (!item) return null;
        return <div className="fixed inset-x-0 bottom-0 z-[220] rounded-t-3xl border border-white/10 bg-carbon-canvas p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl">
          <p className="mb-3 text-sm text-white">Acciones para la imagen {index + 1}</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="min-h-11 rounded-full border border-white/15 text-sm text-white" onClick={() => makeCover(index)}>Hacer portada</button>
            <button type="button" className="min-h-11 rounded-full border border-white/15 text-sm text-white" onClick={() => move(index, -1)}>Mover a la izquierda</button>
            <button type="button" className="min-h-11 rounded-full border border-white/15 text-sm text-white" onClick={() => move(index, 1)}>Mover a la derecha</button>
            <button type="button" className="min-h-11 rounded-full border border-red-400/40 text-sm text-red-300" onClick={() => remove(index)}>Quitar</button>
            {item.state === "error" && <button type="button" className="col-span-2 min-h-11 rounded-full bg-gold-accent text-sm text-black" onClick={() => { if (uploadRef.current) void runUploads(uploadRef.current, true, item.id); }}>Reintentar</button>}
          </div>
          <button type="button" className="mt-2 min-h-11 w-full rounded-full bg-white text-sm text-black" onClick={() => setSelectedId(null)}>Cerrar</button>
        </div>;
      })()}
    </div>
  );
});

export default ProductImagesField;
