"use client";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import Cropper from "react-easy-crop";
import { motion } from "framer-motion";
import { CROP_ASPECT } from "@/lib/constants";
import { SpinnerIcon } from "@/components/site/icons";
import type { OrderFlow } from "./useOrderFlow";

/** The crop step, restyled dark. Same options and behaviour as before. */
export function CropDialog({
  flow,
  reduce,
}: {
  flow: OrderFlow;
  reduce: boolean;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [confirming, setConfirming] = useState(false);
  const { imageSrc, orientation, crop, zoom } = flow;

  // Lock page scroll + focus the dialog while open.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const t = setTimeout(() => dialogRef.current?.focus(), 0);
    return () => {
      document.body.style.overflow = prev;
      clearTimeout(t);
    };
  }, []);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      flow.closeModal();
      return;
    }
    if (e.key !== "Tab") return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const focusables = dialog.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input, [tabindex]:not([tabindex="-1"])',
    );
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  async function confirm() {
    if (confirming) return;
    setConfirming(true); // instant feedback; export runs next
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    await flow.confirmCrop();
    setConfirming(false);
  }

  if (!imageSrc) return null;
  const size = orientation === "portrait" ? "10.8 × 14.4 cm" : "14.4 × 10.8 cm";

  const pill = (active: boolean) =>
    `min-h-[40px] rounded-full px-5 text-[14px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e0a140] ${
      active
        ? "bg-[#fbf7f0] text-[#16120e]"
        : "text-[#fbf7f0]/65 hover:text-[#fbf7f0]"
    }`;

  return (
    <motion.div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onKeyDown={onKeyDown}
      initial={reduce ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.25 }}
    >
      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Crop to the frame"
        tabIndex={-1}
        className="flex max-h-full w-full max-w-md flex-col overflow-y-auto rounded-[28px] border border-[#fbf7f0]/10 bg-[#16120e] p-5 text-[#fbf7f0] shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)] focus:outline-none sm:p-6"
        initial={reduce ? false : { opacity: 0, scale: 0.97, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: reduce ? 0 : 0.4, ease: [0.16, 1, 0.3, 1] }}
      >
        <h2 className="font-display text-2xl font-light">Crop to the frame</h2>
        <p className="mt-1 text-[14px] text-[#fbf7f0]/60">
          {size}, {orientation}. Drag and zoom to frame it.
        </p>

        <div
          className="mt-4 inline-flex self-start rounded-full border border-[#fbf7f0]/15 p-1"
          role="group"
          aria-label="Frame orientation"
        >
          <button
            type="button"
            onClick={() => flow.changeOrientation("portrait")}
            aria-pressed={orientation === "portrait"}
            className={pill(orientation === "portrait")}
          >
            Portrait
          </button>
          <button
            type="button"
            onClick={() => flow.changeOrientation("landscape")}
            aria-pressed={orientation === "landscape"}
            className={pill(orientation === "landscape")}
          >
            Landscape
          </button>
        </div>

        <div
          className={`relative mt-4 w-full overflow-hidden rounded-2xl bg-black ${
            orientation === "landscape"
              ? "aspect-[4/3]"
              : "aspect-[3/4] max-h-[52vh] self-center"
          }`}
        >
          <Cropper
            image={imageSrc}
            crop={crop}
            zoom={zoom}
            aspect={CROP_ASPECT[orientation]}
            onCropChange={flow.setCrop}
            onZoomChange={flow.setZoom}
            onCropComplete={flow.onCropComplete}
            objectFit="contain"
          />
        </div>

        <label className="mt-4 flex items-center gap-3 text-[14px] text-[#fbf7f0]/60">
          Zoom
          <input
            type="range"
            min={1}
            max={3}
            step={0.01}
            value={zoom}
            onChange={(e) => flow.setZoom(Number(e.target.value))}
            className="h-11 w-full accent-[#e0a140]"
            aria-label="Zoom"
          />
        </label>

        <div className="mt-4 flex justify-end gap-3">
          <button
            type="button"
            onClick={flow.closeModal}
            className="min-h-[44px] rounded-full border border-[#fbf7f0]/20 px-5 text-[15px] font-medium text-[#fbf7f0] transition-colors hover:border-[#fbf7f0]/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e0a140]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void confirm()}
            aria-busy={confirming}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#e0a140] px-6 text-[15px] font-semibold text-[#16120e] transition-colors hover:bg-[#ebc07e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e0a140] focus-visible:ring-offset-2 focus-visible:ring-offset-[#16120e]"
          >
            {confirming ? <SpinnerIcon width={16} height={16} /> : null}
            Use this crop
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
