import "server-only";
import { getStripe } from "@/lib/stripe";

export interface CheckoutPurchase {
  /** Major units (dollars) from Checkout Session `amount_total`. */
  value: number;
  /** ISO 4217 uppercase, from the session (CAD for this store). */
  currency: string;
}

/** Checkout Session ids Stripe puts in `{CHECKOUT_SESSION_ID}`. */
const SESSION_ID = /^cs_(test|live)_[A-Za-z0-9]+$/;

/**
 * Read the paid Checkout Session total for the Purchase pixel.
 * Does not create, update, or expire the session.
 * Returns null when the id is missing, the payment is not paid, or Stripe
 * cannot be reached — the thank-you page still renders.
 */
export async function lookupCheckoutPurchase(
  sessionId: string | null,
): Promise<CheckoutPurchase | null> {
  if (!sessionId || !SESSION_ID.test(sessionId)) return null;

  try {
    const session = await getStripe().checkout.sessions.retrieve(sessionId);
    if (session.payment_status !== "paid") return null;
    if (session.amount_total == null || !session.currency) return null;
    return {
      value: Number((session.amount_total / 100).toFixed(2)),
      currency: session.currency.toUpperCase(),
    };
  } catch (err) {
    console.error("Could not read checkout session for Purchase pixel", err);
    return null;
  }
}
