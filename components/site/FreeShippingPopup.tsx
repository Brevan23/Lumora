"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { CHECKOUT_ATTEMPT_EVENT, CHECKOUT_PROCEED_EVENT } from "@/lib/freeShippingGate";

const SESSION_SHOWN_KEY = "free_shipping_popup_shown";
const SUBSCRIBED_KEY = "free_shipping_popup_subscribed";
const FALLBACK_DELAY_MS = 20_000;

type Stage = "hidden" | "open" | "success";

function isExcludedPath(pathname: string | null) {
  if (!pathname) return false;
  return pathname === "/success" || pathname.startsWith("/admin");
}

export function FreeShippingPopup() {
  const pathname = usePathname();
  const excluded = isExcludedPath(pathname);
  const [stage, setStage] = useState<Stage>("hidden");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [openedForCheckout, setOpenedForCheckout] = useState(false);
  const shownRef = useRef(false);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const openedForCheckoutRef = useRef(false);

  useEffect(() => {
    if (excluded) return; // never attach triggers on excluded routes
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
  }, [excluded]);

  useEffect(() => {
    if (stage === "open") {
      emailInputRef.current?.focus();
    }
  }, [stage]);

  const close = useCallback(() => {
    setStage("hidden");
    if (openedForCheckoutRef.current) {
      openedForCheckoutRef.current = false;
      window.dispatchEvent(new Event(CHECKOUT_PROCEED_EVENT));
      setOpenedForCheckout(false);
    }
  }, []);

  useEffect(() => {
    if (stage === "hidden") return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [stage, close]);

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
      openedForCheckoutRef.current = true;
      setOpenedForCheckout(true);
      setStage("open");
    }
    window.addEventListener(CHECKOUT_ATTEMPT_EVENT, onCheckoutAttempt);
    return () => window.removeEventListener(CHECKOUT_ATTEMPT_EVENT, onCheckoutAttempt);
  }, [excluded]);

  useEffect(() => {
    function onProceedElsewhere() {
      if (openedForCheckoutRef.current) {
        openedForCheckoutRef.current = false;
        setOpenedForCheckout(false);
        setStage("hidden");
      }
    }
    window.addEventListener(CHECKOUT_PROCEED_EVENT, onProceedElsewhere);
    return () => window.removeEventListener(CHECKOUT_PROCEED_EVENT, onProceedElsewhere);
  }, []);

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
      if (openedForCheckoutRef.current) {
        openedForCheckoutRef.current = false;
        window.dispatchEvent(new Event(CHECKOUT_PROCEED_EVENT));
        setOpenedForCheckout(false);
      }
      setTimeout(close, 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (excluded) return null;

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
            role="dialog"
            aria-modal="true"
            aria-labelledby="free-shipping-popup-title"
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
              <p id="free-shipping-popup-title" className="font-display text-xl font-semibold text-ink">
                Thanks — you&rsquo;re on the list.
              </p>
            ) : (
              <>
                <h2 id="free-shipping-popup-title" className="font-display text-2xl font-semibold tracking-tight text-ink">
                  Free shipping across Canada
                </h2>
                <p className="mt-2 text-sm text-muted">
                  Express and US shipping are available at checkout. Leave your email if you&rsquo;d like to hear from us.
                </p>
                <form onSubmit={handleSubmit} className="mt-6 space-y-3">
                  <label htmlFor="free-shipping-email" className="sr-only">
                    Email address
                  </label>
                  <input
                    ref={emailInputRef}
                    id="free-shipping-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-full border border-line px-5 py-3 text-center text-ink outline-none focus-visible:ring-2 focus-visible:ring-amber"
                  />
                  {error && <p className="text-sm text-red-700">{error}</p>}
                  <button type="submit" disabled={submitting} className="btn-primary w-full">
                    {submitting ? "Submitting…" : "Save my email"}
                  </button>
                  {openedForCheckout && (
                    <button
                      type="button"
                      onClick={close}
                      className="text-sm text-muted underline-offset-2 hover:text-ink hover:underline"
                    >
                      No thanks, continue to checkout
                    </button>
                  )}
                </form>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
