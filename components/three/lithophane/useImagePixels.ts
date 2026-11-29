"use client";
import { useEffect, useState } from "react";

export interface LoadedImage {
  image: HTMLImageElement;
  /** Downsampled RGBA pixels for the heightfield (longest side <= maxSide). */
  pixels: ImageData;
}

/** Longest side of the pixel buffer handed to the heightfield. Grid is coarser anyway. */
const MAX_SIDE = 640;

function sample(image: HTMLImageElement, maxSide: number): ImageData {
  const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
  const w = Math.max(1, Math.round(image.naturalWidth * scale));
  const h = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("2D canvas unavailable");
  ctx.drawImage(image, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h);
}

/** Load a URL (or take a ready <img>) and read its pixels. Null until ready. */
export function useImagePixels(source: string | HTMLImageElement): LoadedImage | null {
  const [loaded, setLoaded] = useState<LoadedImage | null>(null);

  useEffect(() => {
    let cancelled = false;
    const finish = (img: HTMLImageElement) => {
      if (cancelled) return;
      setLoaded({ image: img, pixels: sample(img, MAX_SIDE) });
    };

    if (typeof source !== "string") {
      if (source.complete && source.naturalWidth > 0) finish(source);
      else source.addEventListener("load", () => finish(source), { once: true });
      return () => {
        cancelled = true;
      };
    }

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => finish(img);
    img.src = source;
    return () => {
      cancelled = true;
      img.onload = null;
    };
  }, [source]);

  return loaded;
}
