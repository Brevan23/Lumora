/**
 * The hero's choreography as a pure function of scroll progress (0..1).
 *
 *   arrival -> one 360 turn (first half unlit, with a raking light across the
 *   carving; the light comes on while the plate faces away; second half lit, so
 *   the photo is revealed by the rotation) -> the black frame closes in around
 *   the plate as it lands, as one continuous move -> short framed hold (CTA).
 *
 * Pure, so the scene stays dumb, every beat is reversible, and the beats are
 * easy to retune (and unit-test) in one place.
 */

/** Text beats: which copy block is showing. */
export const BEATS = [
  { id: "arrival", start: 0 },
  { id: "light", start: 0.3 },
  { id: "framed", start: 0.72 },
] as const;

export type BeatId = (typeof BEATS)[number]["id"];

export function beatAt(p: number): number {
  let index = 0;
  BEATS.forEach((b, i) => {
    if (p >= b.start) index = i;
  });
  return index;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** Smoothstep between edges a and b. */
export function smooth(a: number, b: number, x: number): number {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
/** Ease-in-out across the WHOLE turn (sine: never stalls mid-turn). */
const easeInOutSine = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(t));

/** Scroll span of the full 360. */
export const TURN = { start: 0.06, end: 0.72 } as const;
/** The frame closes in over the last ~15% of the turn and the landing. */
export const FRAME = { start: 0.62, end: 0.82 } as const;
/** Resting angle on arrival: a slight three-quarter view so the relief reads. */
const START_YAW = 0.3;

export interface HeroPose {
  /** Backlight 0..1, briefly above 1 at the switch-on flare. */
  lit: number;
  /** Frame settle 0..1. */
  frame: number;
  /** Plate rotation about its vertical axis, radians (START_YAW .. 2*PI). */
  yaw: number;
  /** Idle sway/bob amount 0..1 (only at rest). */
  idle: number;
  /** Camera distance multiplier (1 = framed). */
  zoom: number;
  /** Dust brightness 0..1. */
  dust: number;
  /** Key-light azimuth, radians: rakes across the relief during the first half-turn. */
  keyAz: number;
}

export function poseAt(p: number): HeroPose {
  const turn = easeInOutSine((p - TURN.start) / (TURN.end - TURN.start));
  // Spring-like landing: a couple of degrees past front, then back to rest,
  // while the frame seats around the plate.
  const overshoot = 0.045 * (smooth(0.68, 0.735, p) - smooth(0.735, 0.8, p));
  const yaw = START_YAW + (2 * Math.PI - START_YAW) * turn + overshoot;

  // Light comes on while the plate faces away (~150..210 deg), with a flare.
  const flare = smooth(0.345, 0.385, p) - smooth(0.385, 0.46, p);
  const lit = smooth(0.315, 0.385, p) + 0.35 * flare;

  const frame = smooth(FRAME.start, FRAME.end, p);
  // Key light sweeps from left to right while the unlit plate turns.
  const keyAz = -1.2 + 2.4 * smooth(TURN.start, 0.37, p);

  return {
    lit,
    frame,
    yaw,
    idle: 1 - smooth(0.02, 0.06, p) + 0.35 * smooth(0.82, 0.9, p),
    zoom: 1 + 0.04 * frame,
    dust: 0.28 + 0.72 * Math.min(lit, 1) * (1 - 0.4 * frame),
    keyAz,
  };
}
