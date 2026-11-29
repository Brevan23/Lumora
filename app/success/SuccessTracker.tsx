"use client";
import { useEffect } from "react";
import { trackPurchase } from "@/components/MetaPixel";

/**
 * Fires the Meta Pixel Purchase event once per session_id. A sessionStorage
 * guard + the Pixel eventID (the session id) prevent double-counting on
 * refresh/bookmark. `valueCents` is the Stripe amount_total resolved on the
 * server; null falls the helper back to the flat base price.
 */
export function SuccessTracker({
  sessionId,
  valueCents,
}: {
  sessionId: string | null;
  valueCents: number | null;
}) {
  useEffect(() => {
    if (!sessionId) return;
    const key = `lumora_purchase_${sessionId}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // sessionStorage unavailable — the Pixel eventID still dedupes server-side.
    }
    trackPurchase(sessionId, valueCents ?? undefined);
  }, [sessionId, valueCents]);

  return null;
}
