"use client";
import { useEffect } from "react";
import { trackViewContent } from "@/lib/metaPixel";
import { PRICE_CENTS, PRODUCT_NAME } from "@/lib/constants";

// Module-level, not a ref: a strict-mode double-mount (or a client-side return
// to the landing page) must not report a second ViewContent per page load.
let fired = false;

/** Fires the Meta Pixel ViewContent event once on the landing page. */
export function TrackViewContent() {
  useEffect(() => {
    if (fired) return;
    fired = true;
    return trackViewContent(PRODUCT_NAME, PRICE_CENTS / 100);
  }, []);

  return null;
}
