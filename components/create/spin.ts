/**
 * Direct-manipulation spin for the create-page plate. Pure maths, no React:
 * 1:1 drag, inertia from the release velocity, rubber-banded tilt, and a slow
 * auto-rotate that eases back in after a few idle seconds.
 */

export const SPIN = {
  /** Radians of turn per CSS pixel dragged (a full stage width ~ a half turn). */
  radPerPx: Math.PI / 520,
  /** Comfortable tilt range either way, radians. Past it the tilt rubber-bands. */
  pitchLimit: 0.32,
  /** Rubber-band stiffness (0..1): lower = stiffer. */
  rubber: 0.55,
  /** Inertia decay per second (higher = stops sooner). */
  friction: 2.6,
  /** Cap on fling speed, rad/s. */
  maxSpeed: 9,
  /** Auto-rotate speed, rad/s, and the idle delay before it resumes. */
  autoSpeed: 0.28,
  idleDelay: 3.5,
  /** Zoom (camera distance multiplier) limits. */
  zoomMin: 0.62,
  zoomMax: 1.35,
} as const;

export interface SpinState {
  yaw: number;
  pitch: number;
  /** rad/s */
  vYaw: number;
  vPitch: number;
  /** Camera distance multiplier. */
  zoom: number;
  /** Seconds since the last interaction. */
  idle: number;
  dragging: boolean;
}

export const initialSpin = (): SpinState => ({
  yaw: 0,
  pitch: 0,
  vYaw: 0,
  vPitch: 0,
  zoom: 1,
  idle: SPIN.idleDelay, // auto-rotate straight away on an untouched stage
  dragging: false,
});

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/**
 * iOS-style rubber band: identity inside +-limit, then resistance that grows
 * with the overshoot and never exceeds 2 * limit.
 */
export function rubberBand(x: number, limit: number, c: number = SPIN.rubber): number {
  const ax = Math.abs(x);
  if (ax <= limit) return x;
  const excess = ax - limit;
  const banded = limit + (1 - 1 / ((excess * c) / limit + 1)) * limit;
  return Math.sign(x) * banded;
}

export interface PointerSample {
  /** ms timestamp */
  t: number;
  x: number;
  y: number;
}

/**
 * Release velocity in px/s from the last ~100 ms of pointer samples. A pause
 * before letting go (no recent movement) gives zero, so a held-still release
 * doesn't fling.
 */
export function releaseVelocity(samples: PointerSample[], windowMs = 100): { vx: number; vy: number } {
  if (samples.length < 2) return { vx: 0, vy: 0 };
  const last = samples[samples.length - 1];
  let first = last;
  for (let i = samples.length - 2; i >= 0; i--) {
    if (last.t - samples[i].t > windowMs) break;
    first = samples[i];
  }
  const dt = (last.t - first.t) / 1000;
  if (dt <= 0) return { vx: 0, vy: 0 };
  return { vx: (last.x - first.x) / dt, vy: (last.y - first.y) / dt };
}

/** Turn a release velocity (px/s) into spin velocity (rad/s), capped. */
export function flingFromRelease(vx: number, vy: number): { vYaw: number; vPitch: number } {
  return {
    vYaw: clamp(vx * SPIN.radPerPx, -SPIN.maxSpeed, SPIN.maxSpeed),
    vPitch: clamp(vy * SPIN.radPerPx, -SPIN.maxSpeed, SPIN.maxSpeed) * 0.5,
  };
}

/**
 * Advance the spin by dt seconds when nobody is holding it: inertia decays,
 * tilt springs back inside its range, and auto-rotate eases in after idling.
 */
export function stepSpin(s: SpinState, dt: number, autoRotate: boolean): SpinState {
  if (s.dragging) return { ...s, idle: 0 };
  const decay = Math.exp(-SPIN.friction * dt);
  let { yaw, pitch, vYaw, vPitch } = s;
  const idle = s.idle + dt;

  const auto = autoRotate && idle > SPIN.idleDelay;
  yaw += vYaw * dt;
  if (auto) {
    // Ease toward the slow auto speed, keeping the direction of the last fling.
    const dir = vYaw < 0 ? -1 : 1;
    vYaw += (dir * SPIN.autoSpeed - vYaw) * (1 - Math.exp(-0.8 * dt));
  } else {
    vYaw *= decay;
  }
  pitch += vPitch * dt;
  vPitch *= decay;

  // Tilt springs back into range (and gently toward level once idle).
  const target = idle > SPIN.idleDelay ? 0 : clamp(pitch, -SPIN.pitchLimit, SPIN.pitchLimit);
  const k = idle > SPIN.idleDelay ? 1.2 : 10;
  pitch += (target - pitch) * (1 - Math.exp(-k * dt));

  return { ...s, yaw, pitch, vYaw, vPitch, idle };
}

export function clampZoom(z: number): number {
  return clamp(z, SPIN.zoomMin, SPIN.zoomMax);
}
