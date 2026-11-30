"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Area } from "react-easy-crop";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import {
  DEFAULT_ORIENTATION,
  DEFAULT_PRINT_TYPE,
  DEFAULT_FRAME_COLOR,
  MAX_UPLOAD_BYTES,
  JPEG_QUALITY,
  STORAGE_BUCKET,
  SUPPORTED_INPUT_EXT,
} from "@/lib/constants";
import type { FrameColor, Orientation, PrintType, ShipCountry } from "@/lib/types";
import { waitForFreeShippingGate } from "@/lib/freeShippingGate";
import { trackInitiateCheckout } from "@/lib/metaPixel";
import { totalCents } from "./price";

/**
 * The order flow, shared by the /create page and the legacy UploadSection.
 *
 * Moved here unchanged from UploadSection: HEIC conversion, validation, crop
 * export at full resolution, the size cap, the Meta Pixel InitiateCheckout
 * call, the free-shipping gate, the signed-URL upload and the /api/checkout
 * request (same endpoints, same payload). Only the UI around it is new.
 */

export type OrderStage =
  | "idle"
  | "validating"
  | "converting"
  | "cropping"
  | "ready"
  | "uploading"
  | "error";

/** User-facing messages (copy deck, section 12). */
export const ORDER_ERRORS = {
  type: "Please choose a JPG, PNG or HEIC photo.",
  read: "This photo could not be read. Please try another.",
  prepare: "Your photo could not be prepared. Please try again.",
  tooLarge: "This photo is too large. Please try a smaller one.",
  checkout: "Checkout could not open. Please try again.",
} as const;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load image"));
    img.src = src;
  });
}

/** Export the selected crop at FULL source resolution as a JPEG blob. */
async function exportCrop(src: string, area: Area, quality: number): Promise<Blob | null> {
  const img = await loadImage(src);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(area.width));
  canvas.height = Math.max(1, Math.round(area.height));
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/jpeg", quality));
}

export function useOrderFlow() {
  const [stage, setStage] = useState<OrderStage>("idle");
  const [error, setError] = useState<string | null>(null);
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [croppedUrl, setCroppedUrl] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [orientation, setOrientation] = useState<Orientation>(DEFAULT_ORIENTATION);
  /** Orientation of the confirmed crop: what will actually be printed. */
  const [committedOrientation, setCommittedOrientation] =
    useState<Orientation>(DEFAULT_ORIENTATION);
  const [printType, setPrintType] = useState<PrintType>(DEFAULT_PRINT_TYPE);
  /** Destination country. Checkout locks the Stripe address + rates to it. */
  const [shipCountry, setShipCountry] = useState<ShipCountry>("CA");
  /** "none" = plate only (cheaper, no frame). Priced again on the server. */
  const [frameColor, setFrameColor] = useState<FrameColor>(DEFAULT_FRAME_COLOR);

  const croppedBlobRef = useRef<Blob | null>(null);
  const areaRef = useRef<Area | null>(null);
  const committedOrientationRef = useRef<Orientation>(DEFAULT_ORIENTATION);
  const inFlight = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const modalOpen = stage === "cropping";
  const busy = stage === "validating" || stage === "converting";

  // Revoke object URLs on change/unmount.
  useEffect(
    () => () => {
      if (imageSrc) URL.revokeObjectURL(imageSrc);
    },
    [imageSrc],
  );
  useEffect(
    () => () => {
      if (croppedUrl) URL.revokeObjectURL(croppedUrl);
    },
    [croppedUrl],
  );

  function setFail(message: string) {
    setError(message);
    setStage("error");
  }

  async function handleFile(file: File | undefined) {
    setError(null);
    if (!file) return;
    setStage("validating");

    const name = file.name.toLowerCase();
    const isHeic =
      name.endsWith(".heic") ||
      name.endsWith(".heif") ||
      file.type === "image/heic" ||
      file.type === "image/heif";
    const looksImage =
      file.type.startsWith("image/") || SUPPORTED_INPUT_EXT.some((e) => name.endsWith(e));

    if (!looksImage) {
      setFail(ORDER_ERRORS.type);
      if (inputRef.current) inputRef.current.value = "";
      return;
    }

    try {
      let workable: Blob = file;
      if (isHeic) {
        setStage("converting");
        // Browser-only: dynamically import so SSR/prerender never loads libheif.
        const heic2any = (await import("heic2any")).default as (opts: {
          blob: Blob;
          toType?: string;
          quality?: number;
        }) => Promise<Blob | Blob[]>;
        const out = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.92 });
        workable = Array.isArray(out) ? out[0] : out;
      }
      if (imageSrc) URL.revokeObjectURL(imageSrc);
      setImageSrc(URL.createObjectURL(workable));
      setCrop({ x: 0, y: 0 });
      setZoom(1);
      setStage("cropping");
    } catch (err) {
      console.error("photo read/convert failed", err);
      setFail(ORDER_ERRORS.read);
    } finally {
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  const onCropComplete = useCallback((_: Area, areaPixels: Area) => {
    areaRef.current = areaPixels;
  }, []);

  // Switching orientation re-frames the crop, so reset position/zoom.
  function changeOrientation(next: Orientation) {
    if (next === orientation) return;
    setOrientation(next);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
  }

  /** Returns true when the crop was accepted. */
  async function confirmCrop(): Promise<boolean> {
    if (!imageSrc || !areaRef.current) return false;
    try {
      const blob = await exportCrop(imageSrc, areaRef.current, JPEG_QUALITY);
      if (!blob || blob.size === 0) {
        setFail(ORDER_ERRORS.prepare);
        return false;
      }
      if (blob.size > MAX_UPLOAD_BYTES) {
        setFail(ORDER_ERRORS.tooLarge);
        return false;
      }
      croppedBlobRef.current = blob;
      committedOrientationRef.current = orientation;
      setCommittedOrientation(orientation);
      if (croppedUrl) URL.revokeObjectURL(croppedUrl);
      setCroppedUrl(URL.createObjectURL(blob));
      setError(null);
      setStage("ready");
      return true;
    } catch (err) {
      console.error("crop export failed", err);
      setFail(ORDER_ERRORS.prepare);
      return false;
    }
  }

  function closeModal() {
    // Discard any unconfirmed orientation change so it matches the saved crop.
    setOrientation(committedOrientationRef.current);
    setStage(croppedBlobRef.current ? "ready" : "idle");
  }

  /** Re-open the crop for the current photo (keeps position and zoom). */
  function adjustCrop() {
    if (!imageSrc) return;
    setError(null);
    setStage("cropping");
  }

  function chooseFile() {
    inputRef.current?.click();
  }

  async function orderNow() {
    if (inFlight.current || !croppedBlobRef.current) return;
    inFlight.current = true;
    setError(null);
    setStage("uploading");

    // Product total only (dollars): the shipping rate is chosen on the Stripe
    // page, so it is deliberately left out of the reported value.
    trackInitiateCheckout(totalCents(printType, frameColor) / 100);

    await waitForFreeShippingGate();

    try {
      const res = await fetch("/api/upload-url", { method: "POST" });
      if (!res.ok) throw new Error("upload-url failed");
      const { path, token } = (await res.json()) as { path: string; token: string };

      const { error: upErr } = await getBrowserSupabase()
        .storage.from(STORAGE_BUCKET)
        .uploadToSignedUrl(path, token, croppedBlobRef.current, {
          contentType: "image/jpeg",
        });
      if (upErr) throw upErr;

      const checkout = await fetch("/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          photoPath: path,
          orientation,
          printType,
          frameColor,
          shipCountry,
        }),
      });
      if (!checkout.ok) throw new Error("checkout failed");
      const { url } = (await checkout.json()) as { url?: string };
      if (!url) throw new Error("no checkout url");

      window.location.assign(url);
    } catch (err) {
      console.error("order failed", err);
      inFlight.current = false;
      setError(ORDER_ERRORS.checkout);
      setStage("ready");
    }
  }

  return {
    stage,
    error,
    setError,
    busy,
    modalOpen,
    inputRef,
    imageSrc,
    croppedUrl,
    hasPhoto: croppedUrl !== null,
    crop,
    setCrop,
    zoom,
    setZoom,
    orientation,
    committedOrientation,
    changeOrientation,
    printType,
    setPrintType,
    shipCountry,
    setShipCountry,
    frameColor,
    setFrameColor,
    totalCents: totalCents(printType, frameColor),
    handleFile,
    chooseFile,
    onCropComplete,
    confirmCrop,
    closeModal,
    adjustCrop,
    orderNow,
  };
}

export type OrderFlow = ReturnType<typeof useOrderFlow>;
