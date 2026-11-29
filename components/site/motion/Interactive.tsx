"use client";
import { useReducedMotionSafe } from "./useReducedMotionSafe";
import { motion } from "framer-motion";
import { SPRING } from "@/lib/motion";
import type { ReactNode } from "react";

/**
 * Card wrapper with a subtle spring lift on hover + a slight press on tap.
 * Transform-only (never animates shadow/layout). `lift` is the hover rise in px.
 * No-ops for reduced-motion.
 *
 * The card is decorative, so it is kept OUT of the tab order (`tabIndex={-1}`):
 * framer injects `tabindex="0"` on anything with `whileTap`, which would otherwise
 * add a second, silent stop in front of whatever real control the card wraps.
 * Pass `tabIndex={0}` only if a card ever needs to be focusable itself.
 */
export function MotionCard({
  children,
  className,
  lift = 6,
  tabIndex = -1,
}: {
  children: ReactNode;
  className?: string;
  lift?: number;
  tabIndex?: number;
}) {
  const reduce = useReducedMotionSafe();
  return (
    <motion.div
      className={className}
      tabIndex={tabIndex}
      whileHover={reduce ? undefined : { y: -lift, scale: 1.012 }}
      whileTap={reduce ? undefined : { scale: 0.995 }}
      transition={SPRING.hover}
    >
      {children}
    </motion.div>
  );
}

/**
 * Button/link wrapper: a spring lift on hover + press on tap. Wrap an <a>/<button>
 * — keep the button's own classes for colour/glow; this adds the weighted motion.
 * Transform-only. No-ops for reduced-motion or when `disabled`.
 */
export function MotionButton({
  children,
  className,
  disabled = false,
}: {
  children: ReactNode;
  className?: string;
  disabled?: boolean;
}) {
  const reduce = useReducedMotionSafe();
  const active = !reduce && !disabled;
  return (
    <motion.div
      // Decorative wrapper: the <a>/<button> inside is the real tab stop. A fixed
      // tabIndex also keeps server and client HTML identical: framer adds
      // tabindex="0" to anything with whileTap, and whileTap depends on reduced
      // motion, which the server cannot know.
      tabIndex={-1}
      className={`inline-flex ${className ?? ""}`}
      whileHover={active ? { y: -2, scale: 1.025 } : undefined}
      whileTap={active ? { scale: 0.97 } : undefined}
      transition={SPRING.hover}
    >
      {children}
    </motion.div>
  );
}
