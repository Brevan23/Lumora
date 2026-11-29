import Link from "next/link";
import { Header } from "@/components/site/Header";
import { Footer } from "@/components/site/Footer";
import { Reveal } from "@/components/site/motion/Reveal";
import { Atmosphere } from "@/components/site/Atmosphere";
import type { Metadata } from "next";
import { SuccessTracker } from "./SuccessTracker";
import { getStripe } from "@/lib/stripe";
import { BRAND, PRODUCTION_DAYS } from "@/lib/constants";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: `Order received, ${BRAND}` };

/**
 * Real amount paid (cents) for a Checkout session, so the Pixel Purchase value
 * reflects options, shipping and promo codes rather than the flat base price.
 * Returns null on any failure; the client then falls back to that base price.
 */
async function resolveAmountTotal(sessionId: string): Promise<number | null> {
  if (!sessionId.startsWith("cs_")) return null;
  try {
    const session = await getStripe().checkout.sessions.retrieve(sessionId);
    return typeof session.amount_total === "number"
      ? session.amount_total
      : null;
  } catch {
    // Never block the confirmation page on Stripe; and never log the session.
    return null;
  }
}

export default async function SuccessPage({
  searchParams,
}: {
  searchParams: { session_id?: string };
}) {
  const sessionId =
    typeof searchParams.session_id === "string" ? searchParams.session_id : null;
  const valueCents = sessionId ? await resolveAmountTotal(sessionId) : null;

  return (
    <>
      <Header />
      <Atmosphere />
      <main className="relative z-[1] text-bone">
        <div
          aria-hidden
          className="light-pool pointer-events-none absolute left-1/2 top-[38%] h-[80vh] w-[120vw] max-w-[1200px] -translate-x-1/2 -translate-y-1/2"
        />
        <div className="container-content relative flex min-h-[78svh] max-w-xl flex-col items-center justify-center pb-24 pt-36 text-center">
          <Reveal className="flex flex-col items-center">
            {/* The end of the flow: a ring of light, and a check that draws in. */}
            <span className="relative flex h-20 w-20 items-center justify-center rounded-full border border-amber-soft/25 text-amber-soft">
              <span
                aria-hidden
                className="pointer-events-none absolute -inset-10 rounded-full"
                style={{ background: "radial-gradient(closest-side, rgba(224,161,64,0.22), rgba(224,161,64,0))" }}
              />
              <svg width="34" height="34" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="relative">
                <path
                  d="m5 12 4.5 4.5L19 7"
                  pathLength={1}
                  stroke="currentColor"
                  strokeWidth={1.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray={1}
                  className="animate-drawcheck motion-reduce:animate-none"
                />
              </svg>
            </span>
            <span aria-hidden className="gold-rule mx-auto mt-10 bg-gradient-to-r from-transparent via-amber-soft to-transparent" />
            <h1 className="section-title mt-6">
              Thank <em className="accent">you</em>
            </h1>
            <p className="mt-6 text-lg leading-relaxed text-bone/75 text-pretty">
              Your order is in. A confirmation is on its way to your inbox.
            </p>
            <p className="mt-2 leading-relaxed text-bone/70 text-pretty">
              We make each piece to order and ship it within an estimated{" "}
              {PRODUCTION_DAYS.replace(/\s*[–-]\s*/, " to ")} business days.
            </p>
            <Link href="/" className="btn-ghost-light mt-10">
              Return to the site
            </Link>
          </Reveal>
        </div>
      </main>
      <Footer />
      <SuccessTracker sessionId={sessionId} valueCents={valueCents} />
    </>
  );
}
