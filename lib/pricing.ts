// Single source of truth for product prices. Pure and client-safe: the order
// panel shows these numbers and /api/checkout charges them, so they can't drift.
import {
  COLOR_UPCHARGE_CENTS,
  PLATE_ONLY_PRICE_CENTS,
  PRICE_CENTS,
  PRODUCT_NAME,
} from "./constants";
import type { FrameColor, PrintType } from "./types";

/** "none" means the plate is sold on its own, without the frame. */
export function isPlateOnly(frameColor: FrameColor): boolean {
  return frameColor === "none";
}

/** Product price in cents (CAD), before shipping and promo codes. */
export function productPriceCents(printType: PrintType, frameColor: FrameColor): number {
  const base = isPlateOnly(frameColor) ? PLATE_ONLY_PRICE_CENTS : PRICE_CENTS;
  return printType === "color" ? base + COLOR_UPCHARGE_CENTS : base;
}

/** Line-item name shown on the Stripe page, receipt and in Stripe's dashboard. */
export function productName(printType: PrintType, frameColor: FrameColor): string {
  const parts: string[] = [];
  if (printType === "color") parts.push("Full colour");
  if (isPlateOnly(frameColor)) parts.push("Plate only, no frame");
  return parts.length ? `${PRODUCT_NAME} (${parts.join(", ")})` : PRODUCT_NAME;
}

/** Human label for the frame choice (admin table, emails). */
export function frameLabel(frameColor: FrameColor | null | undefined): string {
  if (frameColor === "none") return "Plate only (no frame)";
  if (frameColor === "dark_gray") return "Dark gray frame";
  return "Black frame";
}
