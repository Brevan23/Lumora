"use client";
import { useReducedMotionSafe } from "./motion/useReducedMotionSafe";
import Image from "next/image";
import { motion, type Variants } from "framer-motion";
import { useCanHover } from "./motion/useCanHover";
import { EASE_ENTER, SWITCH_ON_S } from "./motion/ease";

/**
 * A gallery plate that behaves like the real product, lit in the dark.
 *
 *   off  - before it enters view: the pale relief, barely a hint of the photo.
 *   rest - once in view (one time): the light comes up part way and a soft halo
 *          blooms behind it, so the row reads as lit plates on a dark wall.
 *   lit  - hover, keyboard focus or tap: fully switched on.
 *
 * On touch devices there is no hover to give, so in view goes straight to lit.
 * Opacity only: the two images are stacked and pixel-registered and the halo
 * is its own gradient layer, so nothing moves or repaints.
 */

const SIZES = "(max-width: 640px) 60vw, (max-width: 1024px) 36vw, 340px";

const plateFade: Variants = {
  off: { opacity: 0.12 },
  rest: { opacity: 0.6 },
  lit: { opacity: 1 },
};
/** Dims the whole plate (relief included) until it is first lit. */
const veilFade: Variants = {
  off: { opacity: 0.55 },
  rest: { opacity: 0 },
  lit: { opacity: 0 },
};
const haloFade: Variants = {
  off: { opacity: 0 },
  rest: { opacity: 0.45 },
  lit: { opacity: 1 },
};

interface LithophaneTileProps {
  /** Backlit photo: the "on" state. */
  litSrc: string;
  /** Unlit white relief, pixel-registered with `litSrc`: the plate underneath. */
  unlitSrc: string;
  alt: string;
  priority?: boolean;
}

export function LithophaneTile({ litSrc, unlitSrc, alt, priority }: LithophaneTileProps) {
  const reduce = useReducedMotionSafe();
  const canHover = useCanHover();

  const transition = { duration: reduce ? 0 : SWITCH_ON_S, ease: EASE_ENTER };
  // Pointer feedback answers fast; the first switch-on in view is the slow one.
  const hoverTransition = { duration: reduce ? 0 : 0.3, ease: EASE_ENTER };

  return (
    <motion.div
      className="group relative isolate rounded-[3px] outline-none focus-visible:ring-2 focus-visible:ring-amber focus-visible:ring-offset-4 focus-visible:ring-offset-night"
      tabIndex={0}
      role="img"
      aria-label={alt}
      initial="off"
      whileInView={canHover ? "rest" : "lit"}
      viewport={{ once: true, amount: 0.5 }}
      whileHover="lit"
      whileFocus="lit"
      whileTap="lit"
      transition={hoverTransition}
    >
      <motion.div
        aria-hidden
        className="pointer-events-none absolute -inset-[18%] -z-10"
        style={{
          background:
            "radial-gradient(closest-side, rgba(235,170,80,0.32), rgba(224,161,64,0.1) 55%, rgba(224,161,64,0) 100%)",
        }}
        variants={haloFade}
        transition={transition}
      />
      <div className="glow-card aspect-[3/4]">
        <Image src={unlitSrc} alt="" fill sizes={SIZES} className="object-cover" priority={priority} />
        <motion.div className="absolute inset-0" variants={plateFade} transition={transition}>
          <Image src={litSrc} alt="" fill sizes={SIZES} className="object-cover" />
        </motion.div>
        <motion.div aria-hidden className="absolute inset-0 bg-night" variants={veilFade} transition={transition} />
        <div className="glow-card__frame" />
      </div>
    </motion.div>
  );
}
