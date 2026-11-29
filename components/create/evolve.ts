/**
 * "See it evolve": the moment a crop is confirmed, the plate is made in front
 * of the customer. A pure function of seconds since confirm:
 *
 *   0.0 - 2.0s  the relief grows out of the flat plate, bottom to top, unlit,
 *               with a raking light sweeping across the carving as it forms
 *   2.1 - 4.7s  one unprompted turn; the light comes on (with a brief surge)
 *               while the plate faces away, so the photo is revealed by the turn
 *   4.7s        done: control passes to the customer
 */

export const EVOLVE = {
  growEnd: 2.0,
  turnStart: 2.1,
  turnEnd: 4.7,
} as const;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeInOutSine = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(t));

export interface EvolvePose {
  /** Print sweep 0..1. */
  grow: number;
  /** Extra turn on top of the plate's yaw, radians (0 .. 2*PI). */
  turn: number;
  /** Backlight; briefly above 1 at the surge. */
  lit: number;
  /** Key-light azimuth, radians. */
  keyAz: number;
  done: boolean;
}

export function evolvePose(t: number, reduced = false): EvolvePose {
  if (reduced) {
    // No sweep, no turn: the finished plate fades up lit (the stage crossfades).
    return { grow: 1, turn: 0, lit: smooth(0, 0.6, t), keyAz: 0.6, done: t >= 0.6 };
  }
  const grow = easeInOutCubic(clamp01(t / EVOLVE.growEnd));
  const turnT = (t - EVOLVE.turnStart) / (EVOLVE.turnEnd - EVOLVE.turnStart);
  const turn = 2 * Math.PI * easeInOutSine(turnT);
  // Light on while the plate faces away (turn ~ 40%..55%), with a surge.
  const onAt = (f: number) => EVOLVE.turnStart + f * (EVOLVE.turnEnd - EVOLVE.turnStart);
  const lit = smooth(onAt(0.4), onAt(0.55), t) + 0.35 * (smooth(onAt(0.48), onAt(0.58), t) - smooth(onAt(0.58), onAt(0.85), t));
  // The raking light crosses the plate while the relief forms, then settles.
  const keyAz = -1.15 + 1.75 * smooth(0, EVOLVE.growEnd + 0.3, t);
  return { grow, turn, lit, keyAz, done: t >= EVOLVE.turnEnd };
}
