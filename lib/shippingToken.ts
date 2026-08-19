import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import { requireEnv } from "@/lib/env";
import { FREE_SHIPPING_TOKEN_MAX_AGE_SECONDS } from "@/lib/constants";

const PREFIX = "shipping:";

function sign(payload: string): string {
  // Reuses ADMIN_SESSION_SECRET (already required elsewhere) — throws if
  // unset, so an unconfigured server fails closed (normal shipping applies).
  return createHmac("sha256", requireEnv("ADMIN_SESSION_SECRET"))
    .update(payload)
    .digest("hex");
}

/** Cookie value: `shipping:<expiresAtSeconds>.<hmac>`. */
export function createShippingTokenValue(): string {
  const expiresAt = Math.floor(Date.now() / 1000) + FREE_SHIPPING_TOKEN_MAX_AGE_SECONDS;
  const payload = `${PREFIX}${expiresAt}`;
  return `${payload}.${sign(payload)}`;
}

export function verifyShippingTokenValue(value: string | undefined): boolean {
  if (!value) return false;
  const dot = value.lastIndexOf(".");
  if (dot <= 0) return false;
  const payload = value.slice(0, dot);
  const providedSig = value.slice(dot + 1);
  if (!payload.startsWith(PREFIX)) return false;

  let expectedSig: string;
  try {
    expectedSig = sign(payload);
  } catch {
    return false; // secret missing => deny => normal shipping applies
  }

  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;

  const expiresAt = Number.parseInt(payload.slice(PREFIX.length), 10);
  if (!Number.isFinite(expiresAt)) return false;
  return expiresAt > Math.floor(Date.now() / 1000);
}
