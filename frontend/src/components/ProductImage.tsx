'use client';

import { useRef, useState } from "react";
import { cloudinaryImageUrl } from "@/lib/metadata";

interface ProductImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  loading?: "lazy" | "eager";
  decoding?: "async" | "sync" | "auto";
  fetchPriority?: "high" | "low" | "auto";
  fallbackSrc?: string | null;
}

function cloudinaryOptimizedUrl(src: string) {
  return cloudinaryImageUrl(src, "f_auto,q_auto") || src;
}

function ImageFile({ src, alt, className, loading, decoding, fetchPriority, fallbackSrc }: ProductImageProps) {
  const imageRef = useRef<HTMLImageElement | null>(null);
  const canRetryOriginal = Boolean(fallbackSrc && fallbackSrc !== src);
  const [status, setStatus] = useState<"loading" | "loaded" | "error">(src ? "loading" : "error");
  const [usingOriginal, setUsingOriginal] = useState(false);
  const activeSrc = usingOriginal && fallbackSrc ? fallbackSrc : src;

  const handleFailure = () => {
    if (!usingOriginal && canRetryOriginal) {
      setUsingOriginal(true);
      setStatus("loading");
    } else {
      setStatus("error");
    }
  };

  const setImageRef = (image: HTMLImageElement | null) => {
    imageRef.current = image;
    if (!image?.complete) return;
    if (image.naturalWidth > 0) {
      setStatus("loaded");
    } else {
      handleFailure();
    }
  };

  if (status === "error" || !activeSrc) {
    return (
      <div role="img" aria-label="Imagen no disponible" className={`absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/5 px-4 text-iron-gray ${className}`}>
        <svg aria-hidden="true" viewBox="0 0 64 64" className="h-12 w-12 text-gold-accent/45" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M25 13c0 4-3 6-8 8l-8 4c-2 1-3 3-3 5v17h44V30c0-2-1-4-3-5l-8-4c-5-2-8-4-8-8" />
          <path d="M25 13c1 3 3 5 7 5s6-2 7-5M14 47V34m36 13V34M20 10c1-3 4-5 7-5h10c3 0 6 2 7 5" />
        </svg>
        <span className="text-[11px] text-iron-gray">Sin imagen</span>
      </div>
    );
  }

  return (
      <div className="absolute inset-0 bg-white/5">
      {status === "loading" && <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-white/5 via-white/15 to-white/5 motion-safe:animate-pulse motion-reduce:animate-none" />}
      {/* Product images can be added from arbitrary admin URLs, so avoid Next/Image host allowlists here. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img key={activeSrc} ref={setImageRef} src={usingOriginal ? activeSrc : cloudinaryOptimizedUrl(activeSrc)} alt={alt} className={`absolute inset-0 h-full w-full motion-safe:transition-opacity motion-reduce:transition-none duration-300 ${status === "loaded" ? "opacity-100" : "opacity-0"} ${className}`} loading={loading} decoding={decoding} fetchPriority={fetchPriority} onLoad={() => setStatus("loaded")} onError={handleFailure} />
    </div>
  );
}

export default function ProductImage({ src, alt, className = "object-cover", loading = "lazy", decoding = "async", fetchPriority = "auto", fallbackSrc }: ProductImageProps) {
  // Remount when the carousel changes image so a prior failed image does not hide the next one.
  return <ImageFile key={`${src}-${fallbackSrc || ""}`} src={src} alt={alt} className={className} loading={loading} decoding={decoding} fetchPriority={fetchPriority} fallbackSrc={fallbackSrc} />;
}
