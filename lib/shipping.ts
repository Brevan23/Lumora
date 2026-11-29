import "server-only";
import type Stripe from "stripe";
import { getStripe } from "./stripe";
import { formatShippingChoice } from "./format";
import {
  CA_STANDARD_SHIPPING_CENTS,
  CA_STANDARD_SHIPPING_LABEL,
  CA_STANDARD_TRANSIT_DAYS,
  CURRENCY,
  EXPRESS_SHIPPING_CENTS,
  EXPRESS_SHIPPING_LABEL,
  EXPRESS_TRANSIT_DAYS,
  US_SHIPPING_CENTS,
  US_SHIPPING_LABEL,
  US_TRANSIT_DAYS,
} from "./constants";
import type { ShipCountry } from "./types";

/**
 * Hosted Stripe Checkout lists every shipping_option on the session and does
 * not filter them by the address the customer types. Dynamic per-address
 * rates exist only for embedded Checkout / Elements, which this store does
 * not use. The product page picks CA or US, and the session offers only that
 * country's rates with allowed_countries locked to the same country.
 */

/** Express upgrade in cents. EXPRESS_SHIPPING_CENTS overrides the constant. */
export function expressShippingCents(): number {
  const raw = process.env.EXPRESS_SHIPPING_CENTS;
  if (raw == null || raw.trim() === "") return EXPRESS_SHIPPING_CENTS;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 0) {
    console.error(
      `EXPRESS_SHIPPING_CENTS=${raw} is not a non-negative integer; using ${EXPRESS_SHIPPING_CENTS}`,
    );
    return EXPRESS_SHIPPING_CENTS;
  }
  return parsed;
}

export function parseShipCountry(value: unknown): ShipCountry {
  return value === "US" ? "US" : "CA";
}

function rate(
  displayName: string,
  amount: number,
  minimumDays: number,
  maximumDays: number,
): Stripe.Checkout.SessionCreateParams.ShippingOption {
  return {
    shipping_rate_data: {
      type: "fixed_amount",
      display_name: displayName,
      fixed_amount: { amount, currency: CURRENCY },
      delivery_estimate: {
        minimum: { unit: "business_day", value: minimumDays },
        maximum: { unit: "business_day", value: maximumDays },
      },
    },
  };
}

export function shippingOptionsFor(
  country: ShipCountry,
): Stripe.Checkout.SessionCreateParams.ShippingOption[] {
  if (country === "US") {
    return [
      rate(
        US_SHIPPING_LABEL,
        US_SHIPPING_CENTS,
        US_TRANSIT_DAYS.min,
        US_TRANSIT_DAYS.max,
      ),
    ];
  }
  return [
    rate(
      CA_STANDARD_SHIPPING_LABEL,
      CA_STANDARD_SHIPPING_CENTS,
      CA_STANDARD_TRANSIT_DAYS.min,
      CA_STANDARD_TRANSIT_DAYS.max,
    ),
    rate(
      EXPRESS_SHIPPING_LABEL,
      expressShippingCents(),
      EXPRESS_TRANSIT_DAYS.min,
      EXPRESS_TRANSIT_DAYS.max,
    ),
  ];
}

export interface ChosenShipping {
  name: string | null;
  /** Cents actually charged for shipping, after tax. 0 is a selected free rate. */
  amountCents: number | null;
}

/** Name and amount of the rate the customer selected on this Checkout Session. */
export async function readChosenShipping(
  session: Stripe.Checkout.Session,
): Promise<ChosenShipping> {
  const cost = session.shipping_cost;
  if (!cost) return { name: null, amountCents: null };

  const rateRef = cost.shipping_rate;
  let name: string | null = null;
  if (rateRef && typeof rateRef !== "string") {
    name = rateRef.display_name ?? null;
  } else if (typeof rateRef === "string") {
    // The name is display-only. Never let a Stripe lookup failure block the
    // webhook from recording a paid order — the amount is already on the session.
    try {
      const fetched = await getStripe().shippingRates.retrieve(rateRef);
      name = fetched.display_name ?? null;
    } catch (err) {
      console.error(`Could not read shipping rate ${rateRef}`, err);
    }
  }
  return { name, amountCents: cost.amount_total };
}

const SESSION_ID = /^cs_(test|live)_[A-Za-z0-9]+$/;

/** Confirmation-page label, or null when the session can't be read. */
export async function shippingLabelForSession(
  sessionId: string | null,
): Promise<string | null> {
  if (!sessionId || !SESSION_ID.test(sessionId)) return null;
  try {
    const session = await getStripe().checkout.sessions.retrieve(sessionId, {
      expand: ["shipping_cost.shipping_rate"],
    });
    const chosen = await readChosenShipping(session);
    return formatShippingChoice(
      chosen.name,
      chosen.amountCents,
      session.currency,
    );
  } catch (err) {
    console.error("Could not read checkout shipping", err);
    return null;
  }
}
