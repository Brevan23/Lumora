# Free-Shipping Email Popup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Charge a real $10 CAD shipping fee on every order by default, waive it for 24h for visitors who submit their email via an exit-intent popup, and remove the site's now-inaccurate "free shipping" claims.

**Architecture:** A signed HMAC cookie (reusing the existing `ADMIN_SESSION_SECRET`-based signing pattern from `lib/auth.ts`) is set by a new `/api/subscribe` endpoint when an email is submitted. `/api/checkout` reads that cookie and conditionally omits a new Stripe `shipping_options` line item. Emails are also persisted to a new `email_subscribers` Supabase table for future marketing use. A client-side popup component triggers on exit-intent or a timer and drives the whole flow.

**Tech Stack:** Next.js 14 App Router, TypeScript, Supabase (Postgres), Stripe Checkout, Tailwind, Framer Motion (existing patterns only — no new dependencies).

---

### Task 1: Shipping + cookie constants

**Files:**
- Modify: `lib/constants.ts`

- [ ] **Step 1: Add the new constants**

Add near the other pricing constants (after `COLOR_UPCHARGE_CENTS` block):

```ts
/** Flat shipping fee in cents (CAD), charged by default. Waived via the
 * free-shipping popup (see FREE_SHIPPING_COOKIE). */
export const SHIPPING_CENTS = 1000;

/** Cookie set by /api/subscribe once an email is captured; its presence and
 * validity (see lib/shippingToken.ts) waives SHIPPING_CENTS at checkout. */
export const FREE_SHIPPING_COOKIE = "lumora_free_shipping";
export const FREE_SHIPPING_TOKEN_MAX_AGE_SECONDS = 60 * 60 * 24; // 24 hours
```

- [ ] **Step 2: Commit**

```bash
git add lib/constants.ts
git commit -m "feat: add shipping fee and free-shipping cookie constants"
```

---

### Task 2: Signed free-shipping token helper

**Files:**
- Create: `lib/shippingToken.ts`
- Test script: `scripts/verify-shipping-token.ts` (ad hoc, run via `tsx` — this repo has no test framework; `scripts/ref-compare.ts` is the existing precedent for `tsx`-run verification scripts)

This mirrors the `<payload>.<hmac>` pattern already used in `lib/auth.ts`
(`createSessionCookieValue` / `verifySessionCookieValue`), reusing
`ADMIN_SESSION_SECRET` (already a required, fail-closed secret in this repo)
rather than introducing a new env var. The payload is prefixed
`shipping:<expiresAtSeconds>` so a forged/replayed admin session cookie value
can never be mistaken for a shipping token or vice versa.

- [ ] **Step 1: Write `lib/shippingToken.ts`**

```ts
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
```

- [ ] **Step 2: Write the verification script**

```ts
// Ad hoc round-trip check for lib/shippingToken.ts (no test framework in this
// repo — see scripts/ref-compare.ts for precedent). Run:
// node_modules/.bin/tsx scripts/verify-shipping-token.ts
process.env.ADMIN_SESSION_SECRET = "test-secret-do-not-use-in-prod";

import { createShippingTokenValue, verifyShippingTokenValue } from "../lib/shippingToken";

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(`FAIL: ${msg}`);
  console.log(`PASS: ${msg}`);
}

const token = createShippingTokenValue();
assert(verifyShippingTokenValue(token) === true, "fresh token verifies");
assert(verifyShippingTokenValue(undefined) === false, "undefined rejected");
assert(verifyShippingTokenValue("") === false, "empty string rejected");
assert(verifyShippingTokenValue("garbage") === false, "garbage rejected");
assert(
  verifyShippingTokenValue(token.slice(0, -1) + (token.endsWith("0") ? "1" : "0")) === false,
  "tampered signature rejected",
);

const [payload] = token.split(".");
const expiresAt = Number.parseInt(payload.slice("shipping:".length), 10);
const expired = `shipping:${expiresAt - 60 * 60 * 25}`; // 25h in the past
const expiredSigned = `${expired}.${require("crypto")
  .createHmac("sha256", "test-secret-do-not-use-in-prod")
  .update(expired)
  .digest("hex")}`;
assert(verifyShippingTokenValue(expiredSigned) === false, "expired token rejected");

console.log("All shipping token checks passed.");
```

- [ ] **Step 3: Run it and confirm every check passes**

Run: `node_modules/.bin/tsx scripts/verify-shipping-token.ts`
Expected output: five `PASS:` lines followed by `All shipping token checks passed.`, exit code 0. If anything prints `FAIL:`, the script throws — fix `lib/shippingToken.ts` before continuing.

- [ ] **Step 4: Delete the ad hoc script (it was only to validate the helper, not a permanent fixture) and commit the helper**

```bash
rm scripts/verify-shipping-token.ts
git add lib/shippingToken.ts
git commit -m "feat: add signed free-shipping token helper"
```

---

### Task 3: `email_subscribers` table

**Files:**
- Modify: `supabase/schema.sql`

- [ ] **Step 1: Add the table to the schema file**

Add a new section after the `orders` table block (before the storage bucket
section):

```sql
-- ---------------------------------------------------------------------------
-- email_subscribers — captured via the free-shipping popup.
-- ---------------------------------------------------------------------------
create table if not exists public.email_subscribers (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  email text not null unique
);

-- Lock the table down; all access is via the service-role key in server route
-- handlers, which bypasses RLS. No anon/authenticated policies => no client access.
alter table public.email_subscribers enable row level security;
```

- [ ] **Step 2: Run it against the Supabase project**

This file is applied manually (per the header comment already in
`supabase/schema.sql`: "Run this in the Supabase SQL editor"). Paste the new
section into the Supabase SQL editor for this project and run it. Confirm in
the Supabase Table Editor that `email_subscribers` now exists with columns
`id`, `created_at`, `email` and RLS enabled.

- [ ] **Step 3: Commit**

```bash
git add supabase/schema.sql
git commit -m "feat: add email_subscribers table"
```

---

### Task 4: `/api/subscribe` endpoint

**Files:**
- Create: `lib/subscribers.ts`
- Create: `app/api/subscribe/route.ts`

- [ ] **Step 1: Write `lib/subscribers.ts`**

```ts
import "server-only";
import { getSupabaseAdmin } from "./supabase/admin";

/** Inserts the email if new; a duplicate is a silent no-op, not an error. */
export async function addSubscriber(email: string): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from("email_subscribers")
    .upsert({ email }, { onConflict: "email", ignoreDuplicates: true });
  if (error) throw error;
}
```

- [ ] **Step 2: Write `app/api/subscribe/route.ts`**

```ts
import { NextResponse } from "next/server";
import { addSubscriber } from "@/lib/subscribers";
import { createShippingTokenValue } from "@/lib/shippingToken";
import {
  FREE_SHIPPING_COOKIE,
  FREE_SHIPPING_TOKEN_MAX_AGE_SECONDS,
} from "@/lib/constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const email =
    typeof (body as { email?: unknown })?.email === "string"
      ? (body as { email: string }).email.trim().toLowerCase()
      : "";

  if (!EMAIL_REGEX.test(email)) {
    return NextResponse.json({ error: "Invalid email address" }, { status: 400 });
  }

  try {
    await addSubscriber(email);
  } catch (err) {
    console.error("/api/subscribe failed", err);
    return NextResponse.json({ error: "Could not save your email. Please try again." }, { status: 500 });
  }

  let token: string;
  try {
    token = createShippingTokenValue();
  } catch (err) {
    // ADMIN_SESSION_SECRET unset — email is saved, but no waiver cookie.
    console.error("Could not sign free-shipping token", err);
    return NextResponse.json({ ok: true });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(FREE_SHIPPING_COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: FREE_SHIPPING_TOKEN_MAX_AGE_SECONDS,
  });
  return res;
}
```

- [ ] **Step 3: Manually verify against the dev server**

Run: `npm run dev`, then in another terminal:

```bash
curl -i -X POST http://localhost:3000/api/subscribe \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com"}'
```

Expected: `200 OK`, JSON body `{"ok":true}`, and a `Set-Cookie: lumora_free_shipping=shipping:...` header in the response. Re-run the same command — expected: same `200 OK` with `{"ok":true}` (duplicate email is not an error). Then:

```bash
curl -i -X POST http://localhost:3000/api/subscribe \
  -H "Content-Type: application/json" \
  -d '{"email":"not-an-email"}'
```

Expected: `400`, `{"error":"Invalid email address"}`. Confirm in the Supabase Table Editor that `email_subscribers` has exactly one row for `test@example.com`.

- [ ] **Step 4: Commit**

```bash
git add lib/subscribers.ts app/api/subscribe/route.ts
git commit -m "feat: add /api/subscribe endpoint for free-shipping email capture"
```

---

### Task 5: Charge shipping at checkout, waive it with a valid token

**Files:**
- Modify: `app/api/checkout/route.ts`

- [ ] **Step 1: Add the shipping option, conditionally**

In `app/api/checkout/route.ts`, add these imports alongside the existing ones:

```ts
import { SHIPPING_CENTS, FREE_SHIPPING_COOKIE } from "@/lib/constants";
import { verifyShippingTokenValue } from "@/lib/shippingToken";
```

Inside the `POST` handler, before building the Stripe session (right after
computing `unitAmount`), add:

```ts
  const cookieHeader = req.headers.get("cookie") ?? "";
  const shippingCookie = cookieHeader
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${FREE_SHIPPING_COOKIE}=`))
    ?.slice(FREE_SHIPPING_COOKIE.length + 1);
  const freeShipping = verifyShippingTokenValue(shippingCookie);
```

Then, in the `checkout.sessions.create({...})` call, add a `shipping_options`
field (omitted — not an empty array — when `freeShipping` is true, so Stripe
Checkout shows no shipping section at all rather than a $0 line):

```ts
      ...(freeShipping
        ? {}
        : {
            shipping_options: [
              {
                shipping_rate_data: {
                  type: "fixed_amount",
                  fixed_amount: { amount: SHIPPING_CENTS, currency: CURRENCY },
                  display_name: "Shipping",
                },
              },
            ],
          }),
```

Place this spread inside the object passed to `checkout.sessions.create`,
alongside the existing `mode`, `payment_method_types`, `line_items`, etc.
keys.

- [ ] **Step 2: Manually verify against the dev server**

With `npm run dev` running and using Stripe test-mode keys (per
`.env.local`), drive a checkout through the UI (or `curl -i -X POST
http://localhost:3000/api/checkout -H "Content-Type: application/json" -d
'{"photoPath":"<a real uploaded path>"}'` if you have one from a prior
upload) with **no** `lumora_free_shipping` cookie present. Open the returned
Stripe Checkout URL and confirm a "Shipping — $10.00 CAD" line appears with
the total reflecting it.

Then repeat after first hitting `/api/subscribe` in the same browser/curl
session (so the cookie is set) and confirm the new Checkout session shows
**no** shipping line/charge.

- [ ] **Step 3: Commit**

```bash
git add app/api/checkout/route.ts
git commit -m "feat: charge shipping by default, waive with a valid free-shipping token"
```

---

### Task 6: `FreeShippingPopup` component

**Files:**
- Create: `components/site/FreeShippingPopup.tsx`

This follows the `"use client"`, render-nothing-until-ready pattern already
used by `components/MetaPixel.tsx`, and reuses existing brand classes
(`btn-primary`, `card`-style surface, `ivory`/`espresso`/`amber`/`muted`
tokens from `tailwind.config.ts`).

- [ ] **Step 1: Write the component**

```tsx
"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

const SESSION_SHOWN_KEY = "free_shipping_popup_shown";
const SUBSCRIBED_KEY = "free_shipping_popup_subscribed";
const FALLBACK_DELAY_MS = 20_000;

type Stage = "hidden" | "open" | "success";

export function FreeShippingPopup() {
  const [stage, setStage] = useState<Stage>("hidden");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const shownRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (localStorage.getItem(SUBSCRIBED_KEY)) return; // permanently suppressed
    if (sessionStorage.getItem(SESSION_SHOWN_KEY)) return; // already shown this session

    const show = () => {
      if (shownRef.current) return;
      shownRef.current = true;
      sessionStorage.setItem(SESSION_SHOWN_KEY, "1");
      setStage("open");
    };

    const onMouseLeave = (e: MouseEvent) => {
      if (e.clientY <= 0) show();
    };
    document.addEventListener("mouseleave", onMouseLeave);
    const timer = setTimeout(show, FALLBACK_DELAY_MS);

    return () => {
      document.removeEventListener("mouseleave", onMouseLeave);
      clearTimeout(timer);
    };
  }, []);

  function close() {
    setStage("hidden");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error ?? "Something went wrong. Please try again.");
      }
      localStorage.setItem(SUBSCRIBED_KEY, "1");
      setStage("success");
      setTimeout(close, 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AnimatePresence>
      {stage !== "hidden" && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-espresso/60 px-4"
          onClick={close}
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.2 }}
            className="card relative w-full max-w-sm p-8 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              className="absolute right-4 top-4 text-muted transition-colors hover:text-ink"
            >
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
                <path d="M1 1l16 16M17 1L1 17" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </button>

            {stage === "success" ? (
              <p className="font-display text-xl font-semibold text-ink">
                You&rsquo;re set — free shipping applied!
              </p>
            ) : (
              <>
                <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">
                  Get free shipping
                </h2>
                <p className="mt-2 text-sm text-muted">
                  Enter your email and skip the $10 shipping fee on your order.
                </p>
                <form onSubmit={handleSubmit} className="mt-6 space-y-3">
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-full border border-line px-5 py-3 text-center text-ink outline-none focus-visible:ring-2 focus-visible:ring-amber"
                  />
                  {error && <p className="text-sm text-red-700">{error}</p>}
                  <button type="submit" disabled={submitting} className="btn-primary w-full">
                    {submitting ? "Submitting…" : "Get free shipping"}
                  </button>
                </form>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add components/site/FreeShippingPopup.tsx
git commit -m "feat: add free-shipping email capture popup"
```

---

### Task 7: Mount the popup, drop the meta claim

**Files:**
- Modify: `app/layout.tsx`

- [ ] **Step 1: Import and mount `FreeShippingPopup`, update the description**

```ts
import { MetaPixel } from "@/components/MetaPixel";
import { FreeShippingPopup } from "@/components/site/FreeShippingPopup";
import { BRAND } from "@/lib/constants";
```

```ts
export const metadata: Metadata = {
  title: `${BRAND} · Custom Photo Lithophanes`,
  description:
    "Turn a favourite photo into a glowing keepsake. Hand-crafted custom photo lithophanes.",
};
```

```tsx
      <body className="bg-ivory font-sans text-ink antialiased">
        {children}
        <FreeShippingPopup />
        <MetaPixel />
      </body>
```

- [ ] **Step 2: Manually verify in the browser**

Run `npm run dev`, open `http://localhost:3000`, move the mouse up past the
top of the viewport — confirm the popup appears. Reload the page without
submitting — confirm it does **not** reappear (session-suppressed). Open a
fresh incognito window, submit a valid email in the popup, confirm the
success message shows and it auto-closes after ~2s. Reload — confirm it
never reappears (check `localStorage.free_shipping_popup_subscribed === "1"`
in devtools).

- [ ] **Step 3: Commit**

```bash
git add app/layout.tsx
git commit -m "feat: mount free-shipping popup site-wide, drop unconditional free-shipping meta claim"
```

---

### Task 8: Remove remaining unconditional "free shipping" claims

**Files:**
- Modify: `components/site/Hero.tsx:74-76`
- Modify: `components/site/TrustStrip.tsx:4`
- Modify: `components/site/Faq.tsx:16`
- Modify: `app/success/page.tsx:35-37`

- [ ] **Step 1: `components/site/Hero.tsx`** — remove the badge span

Delete:

```tsx
            <span className="rounded-full bg-ivory/10 px-3 py-1 text-xs font-semibold text-ivory ring-1 ring-inset ring-ivory/15">
              Free shipping
            </span>
```

so the price row (`components/site/Hero.tsx:67-77`) ends right after the
strike-through anchor price `</span>`.

- [ ] **Step 2: `components/site/TrustStrip.tsx`** — swap the label, keep the icon

Change:

```ts
  { label: "Free shipping", Icon: TruckIcon },
```

to:

```ts
  { label: "Ships across Canada", Icon: TruckIcon },
```

- [ ] **Step 3: `components/site/Faq.tsx`** — drop the shipping-cost clause

Change:

```ts
    a: `We hand-make and ship your lithophane within an estimated ${PRODUCTION_DAYS} business days, with free shipping across Canada.`,
```

to:

```ts
    a: `We hand-make and ship your lithophane within an estimated ${PRODUCTION_DAYS} business days across Canada.`,
```

- [ ] **Step 4: `app/success/page.tsx`** — drop the shipping-cost clause

Change:

```tsx
          <p className="mt-2 text-muted">
            We hand-craft and ship within an estimated {PRODUCTION_DAYS} business
            days, with free shipping across Canada.
          </p>
```

to:

```tsx
          <p className="mt-2 text-muted">
            We hand-craft and ship within an estimated {PRODUCTION_DAYS} business
            days across Canada.
          </p>
```

- [ ] **Step 5: Grep to confirm no unconditional claims remain**

Run: `grep -rin "free shipping" app components --include=*.tsx --include=*.ts`
Expected: no matches (the popup's own copy says "Get free shipping" /
"skip the $10 shipping fee" inside `FreeShippingPopup.tsx`, which is
conditional/accurate, not an unconditional site-wide claim — if this grep
flags that file, that's expected and fine; confirm no matches in `Hero.tsx`,
`TrustStrip.tsx`, `Faq.tsx`, or `success/page.tsx`).

- [ ] **Step 6: Commit**

```bash
git add components/site/Hero.tsx components/site/TrustStrip.tsx components/site/Faq.tsx app/success/page.tsx
git commit -m "docs: remove unconditional free-shipping claims from site copy"
```

---

### Task 9: End-to-end verification

**Files:** none (verification only)

- [ ] **Step 1: Fresh incognito run-through**

With `npm run dev` running and Stripe in test mode:

1. Open the site in a fresh incognito window. Confirm no "Free shipping"
   text appears in the Hero price row or trust strip (should read "Ships
   across Canada" instead).
2. Trigger the popup (mouse-to-top or wait 20s), submit a real-looking test
   email.
3. Upload a photo and go through checkout. Confirm the Stripe Checkout page
   shows **no** shipping charge and the total matches the product price
   alone.
4. In a separate fresh incognito window (no cookie), go through checkout
   without visiting the popup. Confirm Stripe Checkout shows a "Shipping —
   $10.00 CAD" line and the total includes it.
5. In the Supabase Table Editor, confirm the test email from step 2 is in
   `email_subscribers`.

- [ ] **Step 2: Confirm the build still passes**

Run: `npm run build`
Expected: build succeeds with no new TypeScript/ESLint errors.

- [ ] **Step 3: Update `.env.example` comment (no new var needed, but note the reuse)**

In `.env.example`, just below the `ADMIN_SESSION_SECRET` line's existing
comment, note the additional use:

```
# Required. HMAC-signs the admin session cookie AND the free-shipping popup's
# waiver cookie (see lib/shippingToken.ts). App fails closed if unset.
# Generate: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
ADMIN_SESSION_SECRET=
```

(This replaces the prior single-purpose comment on that line.)

```bash
git add .env.example
git commit -m "docs: note ADMIN_SESSION_SECRET now also signs the free-shipping cookie"
```

---

### Task 10: Trigger the popup on checkout, gating the actual purchase

**Added after user feedback during implementation:** the popup should also
offer free shipping right when someone clicks the checkout button, not just
on exit-intent/timer. Confirmed with the user: this should **interrupt**
checkout (must dismiss or submit before the real `/api/checkout` request
fires), and it must respect the **same suppression rules** as the other
triggers (skip straight to checkout if already subscribed, or already shown
once this session via any trigger).

**Files:**
- Modify: `components/site/FreeShippingPopup.tsx`
- Modify: `components/site/UploadSection.tsx`

The current `FreeShippingPopup.tsx` (after Tasks 6/7's fixes) has this shape
— `close()` at line 69-71, `handleSubmit`'s success branch at lines 87-89,
and the trigger-attaching `useEffect` at lines 28-51 (deps `[excluded]`).
`UploadSection.tsx`'s `orderNow()` (lines 259-295) is the single function
that uploads the photo, calls `/api/checkout`, and redirects to Stripe —
this is the one gate point for "about to check out."

Communication between the two components uses `window` custom events (this
codebase has no context/provider pattern to reuse, and the popup is mounted
at the root layout while `UploadSection` is a page-level component, so a
lightweight global event pair is the least invasive option here).

- [ ] **Step 1: Export event name constants and add checkout-trigger support in `FreeShippingPopup.tsx`**

Add these two exported constants right after the existing top-level consts
(after `const FALLBACK_DELAY_MS = 20_000;`):

```ts
export const CHECKOUT_ATTEMPT_EVENT = "freeshipping:checkout-attempt";
export const CHECKOUT_PROCEED_EVENT = "freeshipping:checkout-proceed";
```

Add a new piece of state alongside the existing `useState` calls (after
`const [submitting, setSubmitting] = useState(false);`):

```ts
  const [openedForCheckout, setOpenedForCheckout] = useState(false);
```

Add a new `useEffect` for the checkout-attempt listener, placed after the
existing Escape-key `useEffect` (i.e. after its closing `}, [stage]);`):

```ts
  useEffect(() => {
    function onCheckoutAttempt() {
      const suppressed =
        excluded ||
        localStorage.getItem(SUBSCRIBED_KEY) ||
        sessionStorage.getItem(SESSION_SHOWN_KEY);
      if (suppressed) {
        window.dispatchEvent(new Event(CHECKOUT_PROCEED_EVENT));
        return;
      }
      shownRef.current = true;
      sessionStorage.setItem(SESSION_SHOWN_KEY, "1");
      setOpenedForCheckout(true);
      setStage("open");
    }
    window.addEventListener(CHECKOUT_ATTEMPT_EVENT, onCheckoutAttempt);
    return () => window.removeEventListener(CHECKOUT_ATTEMPT_EVENT, onCheckoutAttempt);
  }, [excluded]);
```

Replace `close()` with a version that signals checkout can proceed if this
popup instance was opened for a checkout attempt:

```ts
  function close() {
    setStage("hidden");
    if (openedForCheckout) {
      window.dispatchEvent(new Event(CHECKOUT_PROCEED_EVENT));
      setOpenedForCheckout(false);
    }
  }
```

In `handleSubmit`'s success branch, dispatch the proceed event immediately
on a successful subscribe (don't make checkout wait for the 2s auto-close
animation), then clear the flag so `close()` doesn't double-dispatch when
its timeout fires:

```ts
      localStorage.setItem(SUBSCRIBED_KEY, "1");
      setStage("success");
      if (openedForCheckout) {
        window.dispatchEvent(new Event(CHECKOUT_PROCEED_EVENT));
        setOpenedForCheckout(false);
      }
      setTimeout(close, 2000);
```

Finally, add a secondary "no thanks" action so a checkout-triggered popup
can be dismissed without submitting, distinct from the corner close button.
Add it inside the `<form>`, right after the closing `</button>` of the
submit button (still inside the `<form>` element, before `</form>`):

```tsx
                  {openedForCheckout && (
                    <button
                      type="button"
                      onClick={close}
                      className="text-sm text-muted underline-offset-2 hover:text-ink hover:underline"
                    >
                      No thanks, continue to checkout
                    </button>
                  )}
```

- [ ] **Step 2: Gate `orderNow()` on the popup in `UploadSection.tsx`**

Add this import:

```ts
import { CHECKOUT_ATTEMPT_EVENT, CHECKOUT_PROCEED_EVENT } from "./FreeShippingPopup";
```

Add this helper function above `orderNow()` (module-level scope inside the
component file, e.g. just before the component function, or as a plain
top-level function — place it above the component so it isn't recreated on
every render):

```ts
function waitForFreeShippingGate(): Promise<void> {
  return new Promise((resolve) => {
    let resolved = false;
    function onProceed() {
      if (resolved) return;
      resolved = true;
      window.removeEventListener(CHECKOUT_PROCEED_EVENT, onProceed);
      resolve();
    }
    window.addEventListener(CHECKOUT_PROCEED_EVENT, onProceed);
    window.dispatchEvent(new Event(CHECKOUT_ATTEMPT_EVENT));
    // Safety fallback: if nothing ever answers (e.g. popup not mounted),
    // don't block checkout forever.
    setTimeout(onProceed, 5000);
  });
}
```

In `orderNow()`, insert a call to this gate between the existing early-return
guard and the rest of the function, so nothing (no upload, no stage change)
happens until the gate resolves:

```ts
  async function orderNow() {
    if (inFlight.current || !croppedBlobRef.current) return;
    inFlight.current = true;
    setError(null);

    await waitForFreeShippingGate();

    setStage("uploading");
    try {
```

(This replaces the existing `inFlight.current = true; setError(null);
setStage("uploading");` sequence — `setStage("uploading")` now happens AFTER
the gate resolves, not before, so the UI doesn't show an "uploading" spinner
while the popup itself is still up.)

- [ ] **Step 3: Manually verify in the browser**

With `npm run dev` running:

1. Fresh incognito window (nothing suppressed): upload a photo, click the
   checkout button. Confirm the popup appears immediately (before any
   upload network activity starts) with the new "No thanks, continue to
   checkout" link visible below the submit button.
2. Click "No thanks, continue to checkout". Confirm the popup closes and
   checkout proceeds normally (upload starts, then redirects to Stripe).
3. In a fresh incognito window, trigger the popup via exit-intent (or the
   20s timer) first and dismiss it via the X button. Then click the
   checkout button. Confirm the popup does NOT reappear (already shown this
   session) and checkout proceeds immediately.
4. In a fresh incognito window, click checkout, and this time submit a
   valid email in the popup. Confirm checkout proceeds shortly after
   submission (don't need to wait the full 2s), and — combined with Task 5's
   cookie logic — confirm the resulting Stripe session has no shipping
   charge.
5. Confirm the Escape key and backdrop click on a checkout-triggered popup
   also correctly let checkout proceed (both go through `close()`).

- [ ] **Step 4: Confirm build and lint are clean**

Run: `npm run build`
Expected: compiles with no TypeScript/ESLint errors.

- [ ] **Step 5: Commit**

```bash
git add components/site/FreeShippingPopup.tsx components/site/UploadSection.tsx
git commit -m "feat: trigger free-shipping popup on checkout, gating the purchase"
```
