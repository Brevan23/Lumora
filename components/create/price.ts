import { DEFAULT_FRAME_COLOR } from "@/lib/constants";
import { productPriceCents } from "@/lib/pricing";
import type { FrameColor, PrintType } from "@/lib/types";

/** Product total in cents (shipping is resolved server-side at checkout). */
export function totalCents(
  printType: PrintType,
  frameColor: FrameColor = DEFAULT_FRAME_COLOR,
): number {
  return productPriceCents(printType, frameColor);
}
