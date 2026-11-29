"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { CHECKOUT_ATTEMPT_EVENT, CHECKOUT_PROCEED_EVENT } from "@/lib/freeShippingGate";
import { EASE_ENTER, EASE_EXIT } from "./motion/ease";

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
  const dialogRef = useRef<HTMLDivElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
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

  // While open: remember what had focus (restored on close) and lock the page
  // scroll underneath, keeping the scrollbar's space so nothing shifts.
  const isOpen = stage !== "hidden";
  useEffect(() => {
    if (!isOpen) return;
    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    const { overflow, paddingRight } = document.body.style;
    const gap = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    if (gap > 0) document.body.style.paddingRight = `${gap}px`;
    return () => {
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
      restoreFocusRef.current?.focus?.({ preventScroll: true });
    };
  }, [isOpen]);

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
      if (e.key === "Escape") {
        close();
        return;
      }
      // Keep Tab inside the dialog.
      const dialog = dialogRef.current;
      if (e.key !== "Tab" || !dialog) return;
      const focusables = Array.from(
        dialog.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled]), a[href]"),
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !dialog.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !dialog.contains(active))) {
        e.preventDefault();
        first.focus();
      }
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
        throw new Error(data?.error ?? "That did not work. Please try again.");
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
      setError(err instanceof Error ? err.message : "That did not work. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (excluded) return null;

  return (
    <AnimatePresence>
      {stage !== "hidden" && (
        <motion.div
          key="scrim"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: 0.24, ease: EASE_ENTER } }}
          exit={{ opacity: 0, transition: { duration: 0.15, ease: EASE_EXIT } }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 px-4 pb-6 sm:items-center sm:pb-0"
          onClick={close}
        >
          <motion.div
            ref={dialogRef}
            // Grows up from its bottom edge (on phones it rises from the bottom
            // of the screen, where the checkout button is).
            style={{ transformOrigin: "50% 100%" }}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.28, ease: EASE_ENTER } }}
            exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.15, ease: EASE_EXIT } }}
            className="relative w-full max-w-sm overflow-hidden rounded-2xl border border-amber-soft/15 bg-night-raise p-8 text-center text-bone shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)]"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="free-shipping-popup-title"
          >
            {/* A faint pool of light at the top of the panel. */}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 -top-24 h-48"
              style={{ background: "radial-gradient(closest-side, rgba(224,161,64,0.16), rgba(224,161,64,0))" }}
            />
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              className="absolute right-2 top-2 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full text-bone/60 transition-colors duration-150 hover:text-ivory focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber"
            >
              <svg width="16" height="16" viewBox="0 0 18 18" fill="none" aria-hidden="true">
                <path d="M1 1l16 16M17 1L1 17" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
            </button>

            {stage === "success" ? (
              <p id="free-shipping-popup-title" className="relative py-4 font-display text-2xl font-light text-ivory">
                Thank you, you are on the <em className="accent">list.</em>
              </p>
            ) : (
              <div className="relative">
                <span aria-hidden className="gold-rule mx-auto bg-gradient-to-r from-transparent via-amber-soft to-transparent" />
                <h2 id="free-shipping-popup-title" className="mt-5 font-display text-3xl font-light tracking-tight text-ivory">
                  Free shipping across <em className="accent">Canada</em>
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-bone/70">
                  Express and US shipping are available at checkout. Leave your
                  email if you would like to hear from us.
                </p>
                <form onSubmit={handleSubmit} className="mt-7 space-y-3">
                  <label htmlFor="free-shipping-email" className="sr-only">
                    Email
                  </label>
                  <input
                    ref={emailInputRef}
                    id="free-shipping-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="min-h-[48px] w-full rounded-full border border-amber-soft/20 bg-night px-5 py-3 text-center text-ivory outline-none transition-colors duration-150 placeholder:text-bone/45 focus-visible:border-amber-soft/60 focus-visible:ring-2 focus-visible:ring-amber/40"
                  />
                  {error && <p className="text-sm text-[#F2A38C]">{error}</p>}
                  <button type="submit" disabled={submitting} className="btn-primary w-full">
                    {submitting ? "Saving" : "Save my email"}
                  </button>
                  {openedForCheckout && (
                    <button
                      type="button"
                      onClick={close}
                      className="inline-flex min-h-[44px] items-center text-sm text-bone/65 underline-offset-4 transition-colors duration-150 hover:text-ivory hover:underline"
                    >
                      Continue without
                    </button>
                  )}
                </form>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
