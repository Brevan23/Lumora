/**
 * Pure lithophane heightfield maths. No React, no three.js, no DOM: takes raw
 * RGBA pixels and returns plate thickness per grid cell, so it runs the same in
 * the browser, a worker, or a unit test.
 *
 * A lithophane is lit from behind: thin plastic lets more light through, thick
 * plastic less. So by default (`invert: true`) dark pixels become THICK and
 * light pixels THIN, which makes the transmitted glow reproduce the photo.
 */

/** Anything shaped like the DOM's ImageData. */
export interface PixelSource {
  width: number;
  height: number;
  /** RGBA, row-major, 4 bytes per pixel. */
  data: ArrayLike<number>;
}

export interface HeightfieldOptions {
  /** Grid samples along the image's LONGER side. The shorter side follows the aspect. */
  resolution: number;
  /** Thickness at the brightest pixel (with invert), in your scene units. */
  minThickness: number;
  /** Thickness at the darkest pixel (with invert), in your scene units. */
  maxThickness: number;
  /** Dark = thick (a true lithophane). Default true. */
  invert?: boolean;
  /**
   * Flat rim around the edge at max thickness, as a fraction of the image's
   * shorter side (e.g. 0.025). Gives the plate clean, straight edges like a real
   * printed lithophane border. Default 0 (no rim).
   */
  border?: number;
}

export interface Heightfield {
  /** Grid columns (x). */
  cols: number;
  /** Grid rows (y). Row 0 is the TOP of the image. */
  rows: number;
  /** Thickness per cell, `rows * cols`, row-major from the top-left. */
  heights: Float32Array;
  /** Mean Rec. 709 luminance per cell in 0..1 (sRGB-encoded values), same layout. */
  luminance: Float32Array;
  /** Rim width in cells (0 when no border). */
  borderCells: number;
  minThickness: number;
  maxThickness: number;
}

/** Rec. 709 luma weights, applied to 0..255 channels, returned in 0..1. */
export function luminanceOf(r: number, g: number, b: number): number {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/** Grid size for an image, keeping its aspect ratio. Never below 2 x 2. */
export function gridSize(
  width: number,
  height: number,
  resolution: number,
): { cols: number; rows: number } {
  const res = Math.max(2, Math.round(resolution));
  if (width >= height) {
    return { cols: res, rows: Math.max(2, Math.round((res * height) / width)) };
  }
  return { cols: Math.max(2, Math.round((res * width) / height)), rows: res };
}

/**
 * Box-filtered downsample to the grid, then luminance -> thickness.
 * Each cell averages every source pixel it covers, so small grids stay smooth
 * instead of aliasing.
 */
export function computeHeightfield(
  pixels: PixelSource,
  options: HeightfieldOptions,
): Heightfield {
  const { width, height, data } = pixels;
  if (width < 1 || height < 1) throw new Error("computeHeightfield: empty image");
  if (data.length < width * height * 4) {
    throw new Error("computeHeightfield: data is shorter than width * height * 4");
  }
  const { minThickness, maxThickness } = options;
  if (!(maxThickness >= minThickness)) {
    throw new Error("computeHeightfield: maxThickness must be >= minThickness");
  }
  const invert = options.invert ?? true;
  const { cols, rows } = gridSize(width, height, options.resolution);
  const span = maxThickness - minThickness;
  const borderCells =
    options.border && options.border > 0
      ? Math.max(1, Math.round(options.border * Math.min(cols, rows)))
      : 0;

  const heights = new Float32Array(cols * rows);
  const luminance = new Float32Array(cols * rows);

  for (let gy = 0; gy < rows; gy++) {
    const y0 = Math.floor((gy * height) / rows);
    const y1 = Math.max(y0 + 1, Math.floor(((gy + 1) * height) / rows));
    for (let gx = 0; gx < cols; gx++) {
      const x0 = Math.floor((gx * width) / cols);
      const x1 = Math.max(x0 + 1, Math.floor(((gx + 1) * width) / cols));
      let sum = 0;
      let n = 0;
      for (let y = y0; y < y1 && y < height; y++) {
        let i = (y * width + x0) * 4;
        for (let x = x0; x < x1 && x < width; x++, i += 4) {
          sum += luminanceOf(data[i], data[i + 1], data[i + 2]);
          n++;
        }
      }
      const lum = n > 0 ? sum / n : 0;
      const k = gy * cols + gx;
      luminance[k] = lum;
      const inRim =
        gx < borderCells || gy < borderCells || gx >= cols - borderCells || gy >= rows - borderCells;
      heights[k] = inRim ? maxThickness : minThickness + (invert ? 1 - lum : lum) * span;
    }
  }

  return { cols, rows, heights, luminance, borderCells, minThickness, maxThickness };
}
