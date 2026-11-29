"use client";

import { useReducedMotionSafe } from "./useReducedMotionSafe";
import { motion, type Variants } from "framer-motion";
import type { ReactNode } from "react";
import { VIEWPORT } from "@/lib/motion";
import { EASE_ENTER } from "./ease";

/** Content entrances: short, soft, transform + opacity only. */
const REVEAL_S = 0.45;

/**
 * Reveal — softly fades + rises its children into view once, as they scroll in.
 * Respects prefers-reduced-motion (appears instantly, no transform).
 *
 * The markup is identical either way: reduced motion is unknown on the server,
 * so swapping elements on it caused hydration mismatches. Only timing changes.
 */
export function Reveal({
  children,
  className,
  delay = 0,
  y = 14,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}) {
  const reduce = useReducedMotionSafe();
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={VIEWPORT}
      transition={reduce ? { duration: 0 } : { duration: REVEAL_S, ease: EASE_ENTER, delay }}
    >
      {children}
    </motion.div>
  );
}

const groupVariants: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.05, delayChildren: 0.03 } },
};

const itemVariantsInstant: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0 } },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 14 },
  visible: { opacity: 1, y: 0, transition: { duration: REVEAL_S, ease: EASE_ENTER } },
};

/**
 * RevealGroup + RevealItem — staggered version for grids/lists. Wrap the
 * container in <RevealGroup> and each child in <RevealItem>; they ripple in
 * one after another. Reduced-motion renders everything instantly.
 */
export function RevealGroup({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const reduce = useReducedMotionSafe();
  return (
    <motion.div
      className={className}
      variants={reduce ? undefined : groupVariants}
      initial="hidden"
      whileInView="visible"
      viewport={VIEWPORT}
    >
      {children}
    </motion.div>
  );
}

export function RevealItem({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const reduce = useReducedMotionSafe();
  return (
    <motion.div
      className={className}
      variants={reduce ? itemVariantsInstant : itemVariants}
    >
      {children}
    </motion.div>
  );
}
