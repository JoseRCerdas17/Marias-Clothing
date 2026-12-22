'use client';

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import ProductImage from "@/components/ProductImage";

export type ProductImageItem = {
  id: string;
  url: string;
  previewUrl: string;
  file?: File;
  fingerprint?: string;
  compressedSize?: number;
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

const MAX_SOURCE_FILE_SIZE = 50 * 1024 * 1024;
const MAX_IMAGES = 8;
const MAX_CANVAS_SIDE = 4096;
const FINAL_IMAGE_SIDE = 1600;
const RETRY_IMAGE_SIDE = 1200;
const MIN_OUTPUT_BYTES = 2048;

function imageItemId(prefix: string) {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? `${prefix}-${crypto.randomUUID()}` : `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

type DecodedImage = ImageBitmap | HTMLImageElement;

function releaseImage(image: DecodedImage) {
  if ("close" in image) image.close();
  else image.src = "";
}

async function decodeImage(blob: Blob): Promise<DecodedImage> {
  try {
    if (typeof createImageBitmap === "function") {
      return await createImageBitmap(blob, { imageOrientation: "from-image" });
    }
  } catch {
    // Safari can reject iCloud-only assets or formats it cannot decode.
  }

  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await Promise.race([
      image.decode(),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("La foto tardó demasiado en abrirse")), 20000)),
    ]);
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function imageDimensions(image: DecodedImage) {
  return "naturalWidth" in image
    ? { width: image.naturalWidth, height: image.naturalHeight }
    : { width: image.width, height: image.height };
}

async function canvasBlob(image: DecodedImage, width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("No se pudo preparar la imagen");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
  canvas.width = 0;
  canvas.height = 0;
  if (!blob) throw new Error("No se pudo comprimir la imagen");
  return blob;
}

async function validateBlob(blob: Blob) {
  if (blob.size < MIN_OUTPUT_BYTES) throw new Error("La foto procesada está vacía");
  const image = await decodeImage(blob);
  try {
    const { width, height } = imageDimensions(image);
    if (!width || !height) throw new Error("La foto procesada no tiene dimensiones válidas");
    const canvas = document.createElement("canvas");
    canvas.width = 16;
    canvas.height = 16;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("No se pudo validar la foto");
    context.drawImage(image, 0, 0, 16, 16);
    const pixels = context.getImageData(0, 0, 16, 16).data;
    let minRgb = 255;
    let maxRgb = 0;
    let minAlpha = 255;
    let maxAlpha = 0;
    for (let index = 0; index < pixels.length; index += 4) {
      minRgb = Math.min(minRgb, pixels[index], pixels[index + 1], pixels[index + 2]);
      maxRgb = Math.max(maxRgb, pixels[index], pixels[index + 1], pixels[index + 2]);
      minAlpha = Math.min(minAlpha, pixels[index + 3]);
      maxAlpha = Math.max(maxAlpha, pixels[index + 3]);
    }
    canvas.width = 0;
    canvas.height = 0;
    const hasNoVariance = maxRgb - minRgb === 0 && maxAlpha - minAlpha === 0;
    const isUniformAlmostBlack = hasNoVariance && maxRgb < 3;
    const isUniformlyTransparent = hasNoVariance && maxAlpha === 0;
    if (isUniformAlmostBlack || isUniformlyTransparent) throw new Error("La foto procesada está vacía");
    return { width, height };
  } finally {
    releaseImage(image);
  }
}

async function sha256(blob: Blob) {
  const bytes = await blob.arrayBuffer();
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  const sample = new Uint8Array(bytes).slice(0, 65536);
  let hash = 2166136261;
  for (const byte of sample) hash = Math.imul(hash ^ byte, 16777619);
  return `${blob.size}-${hash >>> 0}`;
}

async function processImage(file: File, outputName: string, targetSide: number) {
  const source = await decodeImage(file);
  try {
    const original = imageDimensions(source);
    if (!original.width || !original.height) throw new Error("No se pudo leer el tamaño de la foto");
    let current: DecodedImage = source;
    let intermediate: DecodedImage | null = null;
    try {
      const sourceSide = Math.max(original.width, original.height);
      if (sourceSide > MAX_CANVAS_SIDE) {
        const scale = MAX_CANVAS_SIDE / sourceSide;
        const blob = await canvasBlob(source, Math.max(1, Math.round(original.width * scale)), Math.max(1, Math.round(original.height * scale)));
        intermediate = await decodeImage(blob);
        current = intermediate;
      }
      const dimensions = imageDimensions(current);
      const scale = Math.min(1, targetSide / Math.max(dimensions.width, dimensions.height));
      const outputWidth = Math.max(1, Math.round(dimensions.width * scale));
      const outputHeight = Math.max(1, Math.round(dimensions.height * scale));
      const blob = await canvasBlob(current, outputWidth, outputHeight);
      const validated = await validateBlob(blob);
      const fingerprint = await sha256(blob);
      return { file: new File([blob], outputName, { type: "image/jpeg" }), original, validated, fingerprint };
    } finally {
      if (intermediate) releaseImage(intermediate);
    }
  } finally {
    releaseImage(source);
  }
}

async function compressImage(file: File, outputName: string) {
  try {
    return await processImage(file, outputName, FINAL_IMAGE_SIDE);
  } catch (firstError) {
    try {
      return await processImage(file, outputName, RETRY_IMAGE_SIDE);
    } catch {
      throw new Error("No se pudo procesar esta foto. Prueba con otra o tómala de nuevo", { cause: firstError });
    }
  }
}

const ProductImagesField = forwardRef<ProductImagesFieldHandle, Props>(function ProductImagesField({ initialImages = [], onChange, maxImages = MAX_IMAGES, resolveUrl = (url) => url }, ref) {
  const [items, setItems] = useState<ProductImageItem[]>(() => initialImages.map((url, index) => ({ id: `saved-${index}`, url, previewUrl: resolveUrl(url), state: "listo", progress: 100 })));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [warning, setWarning] = useState("");
  const uploadRef = useRef<((file: File, onProgress: (progress: number) => void) => Promise<string>) | null>(null);
  const itemsRef = useRef(items);
  const objectUrls = useRef(new Set<string>());
  const fingerprintsInProgress = useRef(new Set<string>());

  useEffect(() => {
    itemsRef.current = items;
    onChange?.(items);
  }, [items, onChange]);

  useEffect(() => () => {
    objectUrls.current.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const updateItems = useCallback((next: ProductImageItem[] | ((current: ProductImageItem[]) => ProductImageItem[])) => {
    // Keep the ref in sync synchronously: getItems() must return the latest
    // uploaded URLs immediately after an upload resolves, before React renders.
    const value = typeof next === "function" ? next(itemsRef.current) : next;
    itemsRef.current = value;
    setItems(value);
  }, []);

  function addFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files || []);
    event.target.value = "";
    setWarning("");
    const valid = selected.filter((file) => {
      const type = file.type.toLowerCase();
      const extension = file.name.toLowerCase().split(".").pop();
      return file.size <= MAX_SOURCE_FILE_SIZE && ["image/jpeg", "image/png", "image/webp"].includes(type) && ["jpg", "jpeg", "png", "webp"].includes(extension || "");
    });
    const tooLarge = selected.filter((file) => file.size > MAX_SOURCE_FILE_SIZE);
    const unsupported = selected.filter((file) => !valid.includes(file) && file.size <= MAX_SOURCE_FILE_SIZE);
    const remaining = maxImages - itemsRef.current.length;
    const accepted = valid.slice(0, Math.max(0, remaining));
    const messages = [
      tooLarge.length ? "Cada archivo debe pesar máximo 50 MB." : "",
      unsupported.length ? "Usa fotos JPEG, PNG o WebP. Las fotos HEIC/HEIF deben convertirse antes de agregarlas." : "",
      valid.length > accepted.length ? `Solo puedes tener ${maxImages} imágenes por producto.` : "",
    ].filter(Boolean);
    if (messages.length) setWarning(messages.join(" "));
    if (!accepted.length) return;
    const additions = accepted.map((file, index) => {
      const url = URL.createObjectURL(file);
      objectUrls.current.add(url);
      return { id: imageItemId(`new-${index}`), url, previewUrl: url, file, state: "pendiente" as const, progress: 0 };
    });
    updateItems((current) => [...current, ...additions]);
  }

  function move(id: string, direction: -1 | 1) {
    updateItems((current) => {
      const index = current.findIndex((item) => item.id === id);
      if (index < 0) return current;
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    setSelectedId(null);
  }

  function remove(id: string) {
    updateItems((current) => {
      const index = current.findIndex((item) => item.id === id);
      const removed = current[index];
      if (removed?.url.startsWith("blob:")) {
        URL.revokeObjectURL(removed.url);
        objectUrls.current.delete(removed.url);
      }
      return current.filter((_, itemIndex) => itemIndex !== index);
    });
    setSelectedId(null);
  }

  function makeCover(id: string) {
    updateItems((current) => {
      const index = current.findIndex((item) => item.id === id);
      if (index < 0) return current;
      return [current[index], ...current.filter((_, itemIndex) => itemIndex !== index)];
    });
    setSelectedId(null);
  }

  const runUploads = useCallback(async (upload: (file: File, onProgress: (progress: number) => void) => Promise<string>, onlyFailed = false, onlyId?: string) => {
    uploadRef.current = upload;
    const candidates = itemsRef.current.filter((item) => item.file && (!onlyFailed || item.state === "error") && (!onlyId || item.id === onlyId));
    if (!candidates.length) return true;
    let failed = false;
    let cursor = 0;
    let uploadIndex = 0;
    async function worker() {
      while (cursor < candidates.length) {
        const item = candidates[cursor++];
        if (!item.file) continue;
        let activeFingerprint: string | null = null;
        updateItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, state: "subiendo", progress: 1, error: undefined } : entry));
        try {
          const outputName = `producto-${Date.now()}-${uploadIndex++}.jpg`;
          const processed = await compressImage(item.file, outputName);
          console.info("[ProductImagesField] Foto procesada", { name: outputName, originalBytes: item.file.size, originalWidth: processed.original.width, originalHeight: processed.original.height, compressedBytes: processed.file.size });
          updateItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, fingerprint: processed.fingerprint, compressedSize: processed.file.size } : entry));
          const duplicate = itemsRef.current.some((entry) => entry.id !== item.id && entry.fingerprint === processed.fingerprint) || fingerprintsInProgress.current.has(processed.fingerprint);
          if (duplicate) {
            if (item.url.startsWith("blob:")) {
              URL.revokeObjectURL(item.url);
              objectUrls.current.delete(item.url);
            }
            updateItems((current) => current.filter((entry) => entry.id !== item.id));
            setWarning("Esa foto ya está agregada.");
            continue;
          }
          fingerprintsInProgress.current.add(processed.fingerprint);
          activeFingerprint = processed.fingerprint;
          const uploadedUrl = await upload(processed.file, (progress) => updateItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, progress } : entry)));
          if (!uploadedUrl || typeof uploadedUrl !== "string" || uploadedUrl.startsWith("blob:")) {
            throw new Error("No se recibió la dirección de la foto subida. Inténtalo de nuevo.");
          }
          updateItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, url: uploadedUrl, previewUrl: uploadedUrl, file: undefined, fingerprint: processed.fingerprint, compressedSize: processed.file.size, state: "listo", progress: 100, error: undefined } : entry));
          fingerprintsInProgress.current.delete(processed.fingerprint);
        } catch (error) {
          failed = true;
          if (activeFingerprint) fingerprintsInProgress.current.delete(activeFingerprint);
          if (error instanceof Error && error.message.includes("No se pudo procesar")) setWarning(error.message);
          updateItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, state: "error", error: error instanceof Error ? error.message : "No se pudo cargar" } : entry));
        }
      }
    }
    await Promise.all([worker(), worker()]);
    if (failed) return false;
    // A candidate that is still present must have a real uploaded URL; a local
    // blob: preview means the upload did not actually finish.
    const incomplete = candidates.some((candidate) => {
      const entry = itemsRef.current.find((item) => item.id === candidate.id);
      return entry ? Boolean(entry.file) || !entry.url || entry.url.startsWith("blob:") : false;
    });
    return !incomplete;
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
        <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={addFiles} />
      </label>
      {warning && <p className="text-[12px] leading-relaxed text-amber-300">{warning}</p>}
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {items.map((item, index) => (
          <button key={item.id} type="button" className="relative aspect-[3/4] overflow-hidden rounded-xl bg-white/5 text-left" onClick={() => setSelectedId(item.id)}>
            <ProductImage src={item.previewUrl || null} alt={`Imagen ${index + 1}`} className={`object-cover ${item.state === "error" ? "opacity-40" : ""}`} />
            {index === 0 && <span className="absolute left-1 top-1 rounded-full bg-gold-accent px-2 py-1 text-[9px] font-semibold uppercase text-black">Portada</span>}
            <span className="absolute bottom-1 left-1 right-1 rounded bg-black/75 px-1 py-1 text-center text-[10px] text-white">{item.state}{item.state === "subiendo" ? ` ${item.progress}%` : ""}{item.compressedSize ? ` · ${(item.compressedSize / 1024).toFixed(0)} KB` : ""}</span>
          </button>
        ))}
      </div>
      {selectedId && (() => {
        const index = items.findIndex((item) => item.id === selectedId);
        const item = items[index];
        if (!item) return null;
        return <div className="fixed inset-x-0 bottom-0 z-[220] rounded-t-3xl border border-white/10 bg-carbon-canvas p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl">
         <p className="mb-3 text-sm text-white">Acciones para la imagen {index + 1}</p>
          {item.error && <p className="mb-3 text-xs leading-relaxed text-red-300">{item.error}</p>}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="min-h-11 rounded-full border border-white/15 text-sm text-white" onClick={() => makeCover(item.id)}>Hacer portada</button>
            <button type="button" className="min-h-11 rounded-full border border-white/15 text-sm text-white" onClick={() => move(item.id, -1)}>Mover a la izquierda</button>
            <button type="button" className="min-h-11 rounded-full border border-white/15 text-sm text-white" onClick={() => move(item.id, 1)}>Mover a la derecha</button>
            <button type="button" className="min-h-11 rounded-full border border-red-400/40 text-sm text-red-300" onClick={() => remove(item.id)}>Quitar</button>
            {item.state === "error" && <button type="button" className="col-span-2 min-h-11 rounded-full bg-gold-accent text-sm text-black" onClick={() => { if (uploadRef.current) void runUploads(uploadRef.current, true, item.id); }}>Reintentar</button>}
          </div>
          <button type="button" className="mt-2 min-h-11 w-full rounded-full bg-white text-sm text-black" onClick={() => setSelectedId(null)}>Cerrar</button>
        </div>;
      })()}
    </div>
  );
});

export default ProductImagesField;
