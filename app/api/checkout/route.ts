import { NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import { createPendingOrder, setOrderSessionId } from "@/lib/orders";
import { requireEnv } from "@/lib/env";
import {
  PHOTO_PATH_REGEX,
  CURRENCY,
  DEFAULT_ORIENTATION,
  DEFAULT_PRINT_TYPE,
  DEFAULT_FRAME_COLOR,
} from "@/lib/constants";
import { productName, productPriceCents } from "@/lib/pricing";
import { parseShipCountry, shippingOptionsFor } from "@/lib/shipping";
import type { Orientation, PrintType, FrameColor } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const photoPath =
    typeof (body as { photoPath?: unknown })?.photoPath === "string"
      ? (body as { photoPath: string }).photoPath
      : "";

  // Reject any path the server did not mint (validation, not interpolation).
  if (!PHOTO_PATH_REGEX.test(photoPath)) {
    return NextResponse.json({ error: "Invalid photo reference" }, { status: 400 });
  }

  const rawOrientation = (body as { orientation?: unknown })?.orientation;
  const orientation: Orientation =
    rawOrientation === "portrait" || rawOrientation === "landscape"
      ? rawOrientation
      : DEFAULT_ORIENTATION;

  const rawPrintType = (body as { printType?: unknown })?.printType;
  const printType: PrintType =
    rawPrintType === "color" || rawPrintType === "standard"
      ? rawPrintType
      : DEFAULT_PRINT_TYPE;

  const rawFrameColor = (body as { frameColor?: unknown })?.frameColor;
  const frameColor: FrameColor =
    rawFrameColor === "black" ||
    rawFrameColor === "dark_gray" ||
    rawFrameColor === "none"
      ? rawFrameColor
      : DEFAULT_FRAME_COLOR;

  // Priced here from validated options only; the client's displayed total is
  // never trusted.
  const unitAmount = productPriceCents(printType, frameColor);

  const shipCountry = parseShipCountry(
    (body as { shipCountry?: unknown })?.shipCountry,
  );

  try {
    const baseUrl = requireEnv("APP_BASE_URL");
    const orderId = await createPendingOrder(
      photoPath,
      orientation,
      printType,
      frameColor,
    );

    const session = await getStripe().checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: CURRENCY,
            unit_amount: unitAmount,
            product_data: {
              name: productName(printType, frameColor),
            },
          },
        },
      ],
      // Locked to the country chosen before redirect. Hosted Checkout cannot
      // swap shipping_options when the customer edits the address, so offering
      // both countries here would let a US address use the free Canada rate.
      shipping_address_collection: { allowed_countries: [shipCountry] },
      // Promotion codes discount product line items only, which is Stripe's default.
      allow_promotion_codes: true,
      shipping_options: shippingOptionsFor(shipCountry),
      metadata: { order_id: orderId, ship_country: shipCountry },
      success_url: `${baseUrl}/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}/`,
    });

    // Persist the session id so the column/index are populated for reconciliation.
    await setOrderSessionId(orderId, session.id);

    return NextResponse.json({ url: session.url });
  } catch (err) {
    console.error("/api/checkout failed", err);
    return NextResponse.json(
      { error: "Could not start checkout. Please try again." },
      { status: 500 },
    );
  }
}
