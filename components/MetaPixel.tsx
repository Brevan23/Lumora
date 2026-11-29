"use client";
import Script from "next/script";
import { PRICE_CENTS, PRODUCT_NAME } from "@/lib/constants";

/** Production dataset id from Meta Events Manager. A pixel id is public (it is
 * visible in the page source of every site that runs one), so it is committed
 * here as the default; NEXT_PUBLIC_META_PIXEL_ID overrides it per environment. */
const HARDCODED_PIXEL_ID = "";

const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID || HARDCODED_PIXEL_ID;

/**
 * Meta Pixel base loader. Fires PageView on load. Renders nothing if
 * NEXT_PUBLIC_META_PIXEL_ID is unset (no errors).
 */
export function MetaPixel() {
  if (!PIXEL_ID) return null;
  return (
    <>
      <Script id="meta-pixel" strategy="afterInteractive">
        {`!function(f,b,e,v,n,t,s)
{if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];
s.parentNode.insertBefore(t,s)}(window,document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
fbq('init','${PIXEL_ID}');
fbq('track','PageView');`}
      </Script>
      <noscript>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          height="1"
          width="1"
          style={{ display: "none" }}
          alt=""
          src={`https://www.facebook.com/tr?id=${PIXEL_ID}&ev=PageView&noscript=1`}
        />
      </noscript>
    </>
  );
}

/**
 * Forward a call to the Pixel's global `fbq`. Silently no-ops on the server and
 * whenever the Pixel is disabled, so tracking can never break the store.
 */
function fbq(...args: unknown[]) {
  if (typeof window === "undefined") return;
  const send = (window as unknown as { fbq?: (...a: unknown[]) => void }).fbq;
  if (!send) return;
  send(...args);
}

/** Fire ViewContent for the single product this store sells. */
export function trackViewContent() {
  fbq("track", "ViewContent", {
    content_name: PRODUCT_NAME,
    content_type: "product",
    currency: "CAD",
    value: PRICE_CENTS / 100,
  });
}

/**
 * Fire InitiateCheckout. `valueCents` is the product total the customer is
 * about to pay (base price plus any option upcharges).
 */
export function trackInitiateCheckout(valueCents: number) {
  fbq("track", "InitiateCheckout", {
    currency: "CAD",
    value: valueCents / 100,
    num_items: 1,
  });
}

/**
 * Fire a deduplicated Purchase event. `eventId` (the Stripe session id) is used
 * as the Pixel eventID so reloading /success never double-counts. `valueCents`
 * is the real Stripe amount_total; it falls back to the base price when the
 * server could not resolve the session.
 */
export function trackPurchase(
  eventId: string,
  valueCents: number = PRICE_CENTS,
) {
  fbq(
    "track",
    "Purchase",
    { currency: "CAD", value: valueCents / 100 },
    { eventID: eventId },
  );
}
