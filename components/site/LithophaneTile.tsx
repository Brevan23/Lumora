"use client";
import Image from "next/image";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import { EASE_OUT } from "@/lib/motion";
import { useCanHover } from "./motion/useCanHover";

/**
 * A gallery plate that behaves like the real product: dim at rest (the lit photo
 * held back to a soft 55% over its white relief, so the picture still reads) and
 * switched fully on by hover, keyboard focus or tap — the photo comes up to full
 * strength and an amber halo blooms behind the card.
 *
 * On touch devices there is no hover to give, so each tile switches itself on as
 * it scrolls into view, once, staggered across the row.
 *
 * Opacity only: the two images are stacked and pixel-registered, the halo is its
 * own blurred layer (never an animated box-shadow), and nothing moves.
 */

const SIZES = "(max-width: 640px) 45vw, (max-width: 1024px) 30vw, 180px";

/**
 * The parent switch owns the label; children with `variants` inherit it. The two
 * layers rest differently: the halo is fully off, the photo only dimmed.
 */
const plateFade: Variants = {
  dim: { opacity: 0.55 },
  lit: { opacity: 1 },
};
const haloFade: Variants = {
  dim: { opacity: 0 },
  lit: { opacity: 1 },
};

interface LithophaneTileProps {
  /** Backlit photo — the "on" state. */
  litSrc: string;
  /** Unlit white relief, pixel-registered with `litSrc` — the plate underneath. */
  unlitSrc: string;
  alt: string;
  caption?: string;
  priority?: boolean;
  /** Position in the row; only used to stagger the touch-device auto-switch-on. */
  index?: number;
}

export function LithophaneTile({
  litSrc,
  unlitSrc,
  alt,
  caption,
  priority,
  index = 0,
}: LithophaneTileProps) {
  const reduce = useReducedMotion();
  const canHover = useCanHover();

  const transition = {
    duration: reduce ? 0 : 0.55,
    ease: EASE_OUT,
    // Stagger only the in-view case — a hover must answer immediately.
    delay: canHover ? 0 : (index % 3) * 0.12,
  };

  return (
    <figure>
      <motion.div
        className="group relative isolate rounded-[1.5rem] outline-none focus-visible:ring-2 focus-visible:ring-amber focus-visible:ring-offset-2 focus-visible:ring-offset-ivory"
        tabIndex={0}
        role="img"
        aria-label={alt}
        initial="dim"
        whileHover="lit"
        whileFocus="lit"
        whileTap="lit"
        whileInView={canHover ? undefined : "lit"}
        viewport={canHover ? undefined : { once: true, amount: 0.6 }}
      >
        <motion.div
          aria-hidden
          className="pointer-events-none absolute -inset-3 -z-10 rounded-[2rem] bg-amber/45 blur-2xl"
          variants={haloFade}
          transition={transition}
        />
        <div className="glow-card aspect-[3/4]">
          <Image
            src={unlitSrc}
            alt=""
            fill
            sizes={SIZES}
            className="object-cover"
            priority={priority}
          />
          <motion.div
            className="absolute inset-0"
            variants={plateFade}
            transition={transition}
          >
            <Image src={litSrc} alt="" fill sizes={SIZES} className="object-cover" />
          </motion.div>
          <div className="glow-card__frame" />
        </div>
      </motion.div>
      {caption ? (
        <figcaption className="mt-3 text-center text-sm text-muted">
          {caption}
        </figcaption>
      ) : null}
    </figure>
  );
}
