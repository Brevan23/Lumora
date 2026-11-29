/**
 * The customer preview's view of the REAL print. Runs the production lithophane
 * code (lib/lithophane) on the exact cropped JPEG that gets uploaded, so what the
 * 3D preview shows comes from the same maths the printer files come from:
 *
 * - Standard (monochrome): lib/lithophane image front-end (BT.601 grey, 1%
 *   autocontrast, 1px blur, cover-fit, gamma 1.2) and thickness mapping
 *   (0.8 mm bright .. 3.0 mm dark), at the production 4.7 samples/mm grid.
 * - Full colour (CMY + White): lib/lithophane/color image front-end, the C/M/Y
 *   layer quantisation with Floyd-Steinberg dithering, and the production
 *   lit-appearance optics (preview-core), on the production 2 samples/mm grid.
 *
 * Pure (no DOM, no Node APIs): runs in a Web Worker in the browser and in
 * vitest. Nothing here is re-derived; every number comes from lib/.
 */
import type { Orientation } from "@/lib/types";
import { processImageToContent } from "@/lib/lithophane/image";
import { buildThicknessField } from "@/lib/lithophane/thickness";
import { DEFAULT_LITHOPHANE_PARAMS } from "@/lib/lithophane/params";
import { processImageToColor } from "@/lib/lithophane/color/image";
import { buildColorFields } from "@/lib/lithophane/color/pipeline";
import { renderColorPreviewRgb } from "@/lib/lithophane/color/preview-core";
import { COLOR_DIMS, DEFAULT_COLOR_PARAMS } from "@/lib/lithophane/color/params";

/** Plate size per orientation, mm (the same table both admin generators use). */
export const PLATE_MM: Record<Orientation, { widthMm: number; heightMm: number }> = COLOR_DIMS;

export interface MonoMap {
  /** Grid columns / rows (vertices). */
  nx: number;
  ny: number;
  /** Printed thickness, mm, row-major, row 0 = TOP of the photo. */
  thicknessMm: Float32Array;
  minMm: number;
  maxMm: number;
}

export interface ColorMap {
  nxv: number;
  nyv: number;
  /**
   * The same production optics run at screen resolution (see
   * computeColorPreviewHi). Absent until computed; the shader then uses it
   * instead of the 2/mm print-grid preview.
   */
  hi?: ColorPreviewHi;
  /** Production lit-appearance preview, sRGB bytes (RGB), row 0 = top. */
  litRgb: Uint8Array;
  /** Total printed stack (white base + C + M + Y + white cap), mm, row 0 = top. */
  surfaceMm: Float32Array;
  minMm: number;
  maxMm: number;
}

export interface PrintMaps {
  orientation: Orientation;
  widthMm: number;
  heightMm: number;
  mono: MonoMap;
  color: ColorMap;
}

export interface PrintMapsOptions {
  /** Mono grid density. Production uses 4.7/mm; phones may pass less. */
  monoSamplesPerMm?: number;
}

export function computePrintMaps(
  jpeg: Uint8Array,
  orientation: Orientation,
  opts: PrintMapsOptions = {},
): PrintMaps {
  // lib's decoders take a Buffer but only read it as bytes (jpeg-js accepts any
  // Uint8Array), so the browser can hand over the raw JPEG bytes.
  const bytes = jpeg as unknown as Buffer;
  const dims = PLATE_MM[orientation];

  // ---- Standard (monochrome), exactly lib/lithophane/index.ts --------------
  const mp = { ...DEFAULT_LITHOPHANE_PARAMS, ...dims };
  const spm = opts.monoSamplesPerMm ?? mp.samplesPerMm;
  const nx = Math.max(2, Math.round(mp.widthMm * spm));
  const ny = Math.max(2, Math.round(mp.heightMm * spm));
  // No printed border in production (borderMm = safetyMm = 0): content = plate.
  const content = processImageToContent(bytes, nx, ny, mp);
  const field = buildThicknessField(content, nx, ny, mp);
  // buildThicknessField stores plate rows bottom-up; the preview wants top-down.
  const thicknessMm = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) {
    thicknessMm.set(field.z.subarray(j * nx, (j + 1) * nx), (ny - 1 - j) * nx);
  }

  // ---- Full colour (CMY + White), exactly lib/lithophane/color/index.ts ---
  const cp = { ...DEFAULT_COLOR_PARAMS, ...dims };
  const cols = Math.max(2, Math.round(cp.widthMm * cp.colorSamplesPerMm));
  const rows = Math.max(2, Math.round(cp.heightMm * cp.colorSamplesPerMm));
  const nxv = cols + 1;
  const nyv = rows + 1;
  const rgb = processImageToColor(bytes, nxv, nyv);
  const fields = buildColorFields(rgb, nxv, nyv, cp);
  const litRgb = renderColorPreviewRgb(fields, cp);
  const surfaceMm = new Float32Array(nxv * nyv);
  let cMin = Infinity;
  let cMax = -Infinity;
  for (let k = 0; k < surfaceMm.length; k++) {
    const v = fields.yellowTop[k] + cp.whiteCapMm; // the cap top = viewer face
    surfaceMm[k] = v;
    if (v < cMin) cMin = v;
    if (v > cMax) cMax = v;
  }

  return {
    orientation,
    ...dims,
    mono: { nx, ny, thicknessMm, minMm: mp.minThicknessMm, maxMm: mp.maxThicknessMm },
    color: { nxv, nyv, litRgb, surfaceMm, minMm: cMin, maxMm: cMax },
  };
}

export interface ColorPreviewHi {
  width: number;
  height: number;
  /** sRGB bytes (RGB), row 0 = top. */
  rgb: Uint8Array;
}

/**
 * Preview-only scale of the white cap's lateral scatter blur (1 = physical).
 * Measured on a hard edge (10-90% width): physical = 1.26 mm, which is 5+ CSS px
 * on a 570 px plate and read as "blurry". 0.25 gives 0.27 mm, as crisp as the
 * standard preview. Colour rendition (all other optics) is unchanged.
 */
export const PREVIEW_SCATTER_SCALE = 0.25;

/**
 * Full-colour lit appearance at SCREEN resolution. Same production code and
 * colour model as the print preview (saturation boost, density per channel,
 * white attenuation + cap desaturation, cap scatter blur in mm), but sampled on
 * a fine grid instead of the 2/mm print grid, with the CONTINUOUS (unquantised)
 * colorant thickness: per-pixel dithering at this resolution would only add
 * grain, and the print's 0.1 mm layer steps are still shown by the geometry.
 * The blur stays at its physical radius (mm) converted to this grid.
 */
export function computeColorPreviewHi(
  jpeg: Uint8Array,
  orientation: Orientation,
  longSidePx: number,
  scatterScale = PREVIEW_SCATTER_SCALE,
): ColorPreviewHi {
  const bytes = jpeg as unknown as Buffer;
  const dims = PLATE_MM[orientation];
  const longMm = Math.max(dims.widthMm, dims.heightMm);
  const spm = longSidePx / longMm; // samples per mm on the fine grid
  const width = Math.max(2, Math.round(dims.widthMm * spm));
  const height = Math.max(2, Math.round(dims.heightMm * spm));
  const p = {
    ...DEFAULT_COLOR_PARAMS,
    ...dims,
    colorSamplesPerMm: spm,
    // Continuous thickness: rounding to a vanishingly thin "layer", no dither.
    layerHeightMm: 1e-6,
    dither: false,
  };
  const rgb = processImageToColor(bytes, width, height);
  const fields = buildColorFields(rgb, width, height, p);
  // renderColorPreviewRgb uses colorSamplesPerMm ONLY for the scatter blur's
  // mm -> px conversion, so scaling it scales the blur and nothing else.
  const out = renderColorPreviewRgb(fields, { ...p, colorSamplesPerMm: spm * scatterScale });
  return { width, height, rgb: out };
}
