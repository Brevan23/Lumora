import { CURRENCY } from "@/lib/constants";

/**
 * Illuminate Memories Meta Pixel.
 * Override with NEXT_PUBLIC_META_PIXEL_ID (inlined at build time).
 * Unset, empty, or non-numeric values fall back to this id.
 */
export const DEFAULT_META_PIXEL_ID = "1034017639410805";

const PIXEL_ID_PATTERN = /^\d{5,20}$/;

function resolvePixelId(): string {
  const raw = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim();
  if (raw && PIXEL_ID_PATTERN.test(raw)) return raw;
  return DEFAULT_META_PIXEL_ID;
}

export const META_PIXEL_ID = resolvePixelId();

/** Meta expects ISO 4217 uppercase. The store charges `cad`. */
export const META_CURRENCY = CURRENCY.toUpperCase();

type Fbq = (...args: unknown[]) => void;

function getFbq(): Fbq | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as Window & { fbq?: Fbq }).fbq;
}

/**
 * Run once `fbq` exists. The base snippet queues calls before fbevents.js
 * finishes loading, so this usually succeeds as soon as the inline script runs.
 * Returns a cleanup that cancels a pending wait (safe under Strict Mode remounts).
 */
export function whenFbq(run: (fbq: Fbq) => void): () => void {
  if (typeof window === "undefined") return () => {};

  let cancelled = false;
  let fired = false;

  const attempt = () => {
    if (cancelled || fired) return true;
    const fbq = getFbq();
    if (!fbq) return false;
    fired = true;
    run(fbq);
    return true;
  };

  if (attempt()) {
    return () => {
      cancelled = true;
    };
  }

  const timer = window.setInterval(() => {
    if (attempt()) window.clearInterval(timer);
  }, 200);
  const giveUp = window.setTimeout(() => window.clearInterval(timer), 10000);

  return () => {
    cancelled = true;
    window.clearInterval(timer);
    window.clearTimeout(giveUp);
  };
}

export function trackPageView(): () => void {
  return whenFbq((fbq) => {
    fbq("track", "PageView");
  });
}

/** Product view on the customize section. */
export function trackViewContent(contentName: string, value: number): () => void {
  return whenFbq((fbq) => {
    fbq("track", "ViewContent", {
      content_name: contentName,
      value,
      currency: META_CURRENCY,
    });
  });
}

/**
 * Fire immediately before leaving for Stripe. Synchronous on purpose: a delayed
 * call would race `location.assign`. If the pixel is not loaded yet, checkout
 * still proceeds — tracking must not change the redirect.
 */
export function trackInitiateCheckout(value: number): void {
  try {
    const fbq = getFbq();
    if (!fbq) return;
    fbq("track", "InitiateCheckout", {
      value,
      currency: META_CURRENCY,
    });
  } catch {
    // Never block the Stripe redirect.
  }
}

/**
 * Purchase on /success. `eventId` is the Stripe Checkout Session id so a future
 * Conversions API event with the same event_id dedupes.
 */
export function trackPurchase(
  eventId: string,
  value: number,
  currency: string,
): void {
  try {
    const fbq = getFbq();
    if (!fbq) return;
    fbq(
      "track",
      "Purchase",
      { value, currency },
      { eventID: eventId },
    );
  } catch {
    // The thank-you page still renders if the pixel throws.
  }
}
