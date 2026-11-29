"use client";
import Image from "next/image";
import { motion, type Variants } from "framer-motion";
import { useReducedMotionSafe } from "./motion/useReducedMotionSafe";
import { EASE_ENTER, SWITCH_ON_S } from "./motion/ease";

/**
 * A photograph presented as a lit object in the dark: it starts slightly dim
 * and, once, as it enters view, "switches on": the image comes up to full and
 * a soft warm halo blooms behind it. Opacity only (a dimming veil over the
 * image, a radial-gradient halo layer), so it never repaints the photo.
 * The box is sized by `aspect`, so space is reserved before the image loads.
 */

const veil: Variants = { off: { opacity: 0.5 }, on: { opacity: 0 } };
const halo: Variants = { off: { opacity: 0 }, on: { opacity: 1 } };

export function LitImage({
  src,
  alt,
  sizes,
  aspect = "aspect-[4/3]",
  emphasis = false,
  priority,
  className,
}: {
  src: string;
  alt: string;
  sizes: string;
  aspect?: string;
  /** The one emphasised piece in a group: a wider, warmer halo. */
  emphasis?: boolean;
  priority?: boolean;
  className?: string;
}) {
  const reduce = useReducedMotionSafe();
  const transition = { duration: reduce ? 0 : SWITCH_ON_S, ease: EASE_ENTER };
  return (
    <motion.div
      className={`relative isolate ${className ?? ""}`}
      initial="off"
      whileInView="on"
      viewport={{ once: true, amount: 0.45 }}
    >
      <motion.div
        aria-hidden
        variants={halo}
        transition={transition}
        className={`pointer-events-none absolute -z-10 ${emphasis ? "-inset-[28%]" : "-inset-[16%]"}`}
        style={{
          background: emphasis
            ? "radial-gradient(closest-side, rgba(235,170,80,0.34), rgba(224,161,64,0.12) 50%, rgba(224,161,64,0) 100%)"
            : "radial-gradient(closest-side, rgba(235,170,80,0.16), rgba(224,161,64,0.05) 55%, rgba(224,161,64,0) 100%)",
        }}
      />
      <div className={`relative overflow-hidden rounded-[3px] bg-night-raise ${aspect}`}>
        <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className="object-cover" />
        <motion.div aria-hidden variants={veil} transition={transition} className="absolute inset-0 bg-night" />
        <div aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_0_0_0_1px_rgba(255,236,206,0.08)]" />
      </div>
    </motion.div>
  );
}
