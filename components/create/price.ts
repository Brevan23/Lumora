import { COLOR_UPCHARGE_CENTS, PRICE_CENTS } from "@/lib/constants";
import type { PrintType } from "@/lib/types";

/** Product total in cents (shipping is resolved server-side at checkout). */
export function totalCents(printType: PrintType): number {
  return printType === "color" ? PRICE_CENTS + COLOR_UPCHARGE_CENTS : PRICE_CENTS;
}
