/**
 * The "printing" sweep: how much of its relief a row of the plate has grown,
 * as layers build from the bottom (v = 0) to the top (v = 1).
 *
 * `progress` runs 0..1; `band` is the soft growth front's height in uv. At
 * progress 0 nothing has grown, at 1 everything has, and every row grows
 * monotonically in between. Mirrored exactly in the plate's vertex shader.
 */
export function growAt(v: number, progress: number, band = 0.18): number {
  const t = (progress * (1 + band) - v) / band;
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

/** GLSL twin of growAt, for the material. */
export const GROW_GLSL = /* glsl */ `
  float growAt(float v, float progress, float band) {
    return smoothstep(0.0, 1.0, (progress * (1.0 + band) - v) / band);
  }
`;
