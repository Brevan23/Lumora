/** A plain number, or a live value read each frame (e.g. a framer-motion MotionValue). */
export type Animatable = number | { get(): number };

export const readValue = (v: Animatable): number => (typeof v === "number" ? v : v.get());
