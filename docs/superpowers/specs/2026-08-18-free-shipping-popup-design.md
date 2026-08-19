# Free-Shipping Email Popup — Design

Date: 2026-08-18

## Problem

The site currently absorbs shipping into the product price — checkout has no
separate shipping line item, and several pages claim "free shipping"
unconditionally (Hero badge, TrustStrip, FAQ, meta description, success page).
We want a real, itemized $10 CAD shipping fee by default, with an exit-intent
popup that waives it for visitors who submit their email — turning "free
shipping" into an actual lead-capture incentive instead of a blanket claim.

## Goals

- Charge $10.00 CAD shipping by default on every Stripe Checkout session.
- Waive that fee only for visitors who've submitted their email via the popup,
  for 24 hours from submission.
- Capture emails into a durable store for future marketing use.
- Remove now-inaccurate "free shipping" claims from existing site copy.

## Non-goals

- No third-party email marketing tool (Klaviyo/Mailchimp) integration — emails
  land in our own DB table only.
- No promo-code entry UI — the waiver is applied automatically via a signed
  cookie, not a code the user types into Stripe Checkout.
- No admin UI for viewing/exporting subscribers (out of scope for this spec).

## Design

### 1. Checkout pricing (`app/api/checkout/route.ts`)

Every Stripe Checkout session gets a `shipping_options` entry:

```ts
shipping_options: [
  {
    shipping_rate_data: {
      type: "fixed_amount",
      fixed_amount: { amount: 1000, currency: CURRENCY },
      display_name: "Shipping",
    },
  },
],
```

If the incoming request carries a valid free-shipping cookie (see below),
`shipping_options` is omitted entirely from the session — no shipping charge
appears at all.

### 2. Signed free-shipping cookie

A new helper (`lib/shippingToken.ts`) issues and verifies an HMAC-signed,
httpOnly cookie `free_shipping_token`:

- Payload: `{ exp: <unix ms, 24h from issue> }`, JSON-stringified.
- Signature: HMAC-SHA256 over the payload using a server secret
  (`SHIPPING_TOKEN_SECRET` env var, validated via existing `requireEnv`
  pattern), base64url-encoded alongside the payload in the cookie value
  (`<payload_b64>.<sig_b64>`).
- `verify(cookieValue)`: recomputes the HMAC, compares in constant time,
  checks `exp` hasn't passed. Returns boolean.
- Cookie attributes: `httpOnly`, `secure` (in production), `sameSite: lax`,
  `maxAge` 24h, `path: /`.

No DB lookup is needed to validate the cookie — this keeps the checkout path
free of an extra round-trip for something that isn't security-critical (worst
case of a forged cookie is a $10 shipping discount, not a data leak).

### 3. Email capture endpoint (new: `app/api/subscribe/route.ts`)

- `POST { email: string }`.
- Server-side validates email format (basic regex, reject obvious garbage).
- Inserts into new `email_subscribers` table:
  - `id` (serial/uuid PK)
  - `email` (text, unique)
  - `created_at` (timestamp, default now)
  - Duplicate email → unique constraint conflict is swallowed (`ON CONFLICT
    DO NOTHING`); this is a no-op, not an error, so re-submitting doesn't
    fail.
- On success (including duplicate), sets the signed free-shipping cookie
  described above.
- Returns `{ ok: true }`. Malformed email → `400`.

Migration: add `email_subscribers` table alongside existing order-related
migrations (follow whatever migration mechanism `lib/orders.ts` /
existing schema setup already uses).

### 4. Popup component (new: `components/site/FreeShippingPopup.tsx`)

Client component, mounted once in `app/layout.tsx` so it's site-wide.

- Visuals: centered modal, dim scrim behind it, built from existing brand
  tokens — `card` surface classes, `btn-primary` for the submit button,
  ivory/espresso/amber palette, Fraunces/sans type already used elsewhere.
- Copy: headline "Get free shipping", subtext "Enter your email and skip the
  $10 shipping fee on your order.", email `<input>`, submit button, small ×
  dismiss control in the corner.
- Trigger (whichever fires first, and only once per page load):
  - Exit-intent: `mouseleave` on `document` where `clientY <= 0` (cursor
    exits toward the browser chrome/tab area) — desktop only signal.
  - Fallback timer: 20s after mount, for mobile/touch devices where
    exit-intent doesn't apply.
- Submit flow: POST to `/api/subscribe`. On success, swap modal content to a
  confirmation state ("You're set — free shipping applied!") and auto-close
  after ~2s. On failure, show inline error, allow retry.
- Suppression rules:
  - A `sessionStorage` flag is set as soon as the popup is shown (trigger
    fired), so closing it doesn't cause it to immediately reappear later in
    the same page/session.
  - A `localStorage` flag `free_shipping_popup_subscribed` is set **only**
    on successful submission. If that flag is present, the popup never
    mounts its triggers again on any future visit. Dismissing without
    submitting does not set this flag — the popup can reappear on a later
    visit.

### 5. Copy cleanup — remove unconditional "free shipping" claims

- `app/layout.tsx`: meta description drops "free shipping across Canada".
- `components/site/Hero.tsx`: remove the "Free shipping" badge line.
- `components/site/TrustStrip.tsx`: replace the `"Free shipping"` item with
  `"Ships across Canada"`, keeping the same `TruckIcon` — preserves the
  3-badge layout without an inaccurate claim.
- `components/site/Faq.tsx`: rephrase the shipping-time answer to drop
  "with free shipping across Canada."
- `app/success/page.tsx`: rephrase to drop "with free shipping across
  Canada."

### 6. Testing

- Manual/integration check: call `/api/subscribe` with a fresh email, confirm
  it sets a valid cookie and a DB row is created.
- Call `/api/subscribe` again with the same email — confirm no error, cookie
  still set.
- Call `/api/checkout` with no cookie — confirm the created Stripe session
  has a `shipping_options` entry with a $10 CAD "Shipping" rate.
- Call `/api/checkout` with a valid free-shipping cookie — confirm
  `shipping_options` is omitted (Stripe Checkout shows no shipping charge).
- Call `/api/checkout` with an expired/tampered cookie — confirm it's treated
  as absent (normal $10 shipping applies).
- Manually verify in-browser: exit-intent trigger fires on desktop, 20s
  fallback fires on a simulated mobile viewport, popup doesn't reappear
  within the same session after dismiss, and never reappears after a
  successful submission (check `localStorage`).
- Visual check against the site's ivory/espresso/amber design language in
  both the popup and the confirmation state.

## Open items resolved during brainstorming

- Shipping fee: $10.00 CAD, itemized as a Stripe `shipping_rate_data` line,
  not baked into product price.
- Waiver mechanism: signed cookie, auto-applied same-browser — no promo code
  UI.
- Email storage: new `email_subscribers` Postgres table, no third-party ESP.
- Trigger: exit-intent + 20s fallback timer.
- Re-show behavior: suppressed permanently only after a successful email
  submission; a dismiss-without-submitting can show again on a later visit.
- Token validity: 24 hours from submission.
