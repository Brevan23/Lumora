"use client";
import { useEffect } from "react";
import { trackPurchase, whenFbq } from "@/lib/metaPixel";

/**
 * Fires Purchase once per Checkout Session. sessionStorage blocks a refresh
 * in this tab; eventID (the session id) is what a future Conversions API
 * event should reuse to dedupe.
 */
export function SuccessTracker({
  sessionId,
  value,
  currency,
}: {
  sessionId: string | null;
  value: number | null;
  currency: string | null;
}) {
  useEffect(() => {
    if (!sessionId || value == null || !currency) return;
    const key = `lumora_purchase_${sessionId}`;

    return whenFbq(() => {
      try {
        if (sessionStorage.getItem(key)) return;
        sessionStorage.setItem(key, "1");
      } catch {
        // sessionStorage unavailable — eventID still dedupes with Conversions API.
      }
      trackPurchase(sessionId, value, currency);
    });
  }, [sessionId, value, currency]);

  return null;
}
