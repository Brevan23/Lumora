import type { Heightfield } from "./heightfield";

/**
 * Real print fields (from the production generator) → the engine's grid.
 * The print grids are fine and fixed (4.7/mm mono, 2/mm colour); the preview
 * mesh has its own resolution, so we bilinearly resample the thickness field
 * (mm, row 0 = top) and convert mm → scene units. Pure; unit-tested.
 */
export function resampleField(
  src: Float32Array,
  sw: number,
  sh: number,
  cols: number,
  rows: number,
): Float32Array {
  const out = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) {
    const fy = rows === 1 ? 0 : (j * (sh - 1)) / (rows - 1);
    const y0 = Math.floor(fy);
    const y1 = Math.min(sh - 1, y0 + 1);
    const ty = fy - y0;
    for (let i = 0; i < cols; i++) {
      const fx = cols === 1 ? 0 : (i * (sw - 1)) / (cols - 1);
      const x0 = Math.floor(fx);
      const x1 = Math.min(sw - 1, x0 + 1);
      const tx = fx - x0;
      const a = src[y0 * sw + x0] * (1 - tx) + src[y0 * sw + x1] * tx;
      const b = src[y1 * sw + x0] * (1 - tx) + src[y1 * sw + x1] * tx;
      out[j * cols + i] = a * (1 - ty) + b * ty;
    }
  }
  return out;
}

/**
 * A Heightfield in scene units from a print thickness field in mm.
 * `rimFraction` adds the engine's flat rim (hidden under the frame lip) at
 * `rimMm`; 0 keeps the print's edge exactly.
 */
export function heightfieldFromPrint(
  srcMm: Float32Array,
  sw: number,
  sh: number,
  cols: number,
  rows: number,
  mmToScene: number,
  minMm: number,
  maxMm: number,
  rimFraction: number,
  rimMm: number,
): Heightfield {
  const mm = resampleField(srcMm, sw, sh, cols, rows);
  const borderCells = rimFraction > 0 ? Math.max(1, Math.round(rimFraction * Math.min(cols, rows))) : 0;
  const heights = new Float32Array(cols * rows);
  const luminance = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const k = j * cols + i;
      const inRim =
        i < borderCells || j < borderCells || i >= cols - borderCells || j >= rows - borderCells;
      const t = inRim ? rimMm : mm[k];
      heights[k] = t * mmToScene;
      luminance[k] = maxMm > minMm ? 1 - (t - minMm) / (maxMm - minMm) : 0;
    }
  }
  return {
    cols,
    rows,
    heights,
    luminance,
    borderCells,
    minThickness: minMm * mmToScene,
    maxThickness: maxMm * mmToScene,
  };
}
