import { DEFAULT_COLOR_PARAMS, type ColorLithophaneParams } from "./params";
import { processImageToColor } from "./image";
import { buildColorFields } from "./pipeline";
import { buildSlab, mergeMeshes, meshToStl } from "./slab";
import { buildThreeMf, type ColorSlabs } from "./threemf";
import { renderColorPreview } from "./preview";

/**
 * Photo → print-ready CMY+White colour lithophane, built on physically-grounded
 * subtractive optics (see optics.ts, validated in scripts/color-spike.ts). The
 * colour is SANDWICHED between two thin CONSTANT white layers:
 *
 *   [LED] ── flat white base ── Cyan ── Magenta ── Yellow ── white cap ── [viewer]
 *
 * The per-pixel C/M/Y stack (fine, dithered) carries BOTH hue and brightness, so
 * NO thick variable white relief is needed — that relief was what scattered the
 * previous design into a washed-out gray. Highlights = ~no colorant (bright);
 * dark pixels = thick colorant (dark, saturated). The white cap diffuses/blends
 * the colours and reads near-white when unlit.
 *
 * Returns a multi-material 3MF (4 objects: W/C/M/Y — the white base + cap are one
 * object), the FOUR per-part STLs (assign by filename on the AMS), and an HONEST
 * lit-appearance preview computed from the same optics as the geometry.
 * Deterministic. Throws on bad geometry.
 */
export interface ColorLithophaneResult {
  /** Multi-material 3MF: White base + Cyan + Magenta + Yellow. */
  threemf: Buffer;
  /** Per-part STLs. Assign each to its filament by filename. */
  stls: {
    white: Buffer;
    cyan: Buffer;
    magenta: Buffer;
    yellow: Buffer;
  };
  /** Predicted lit appearance (same optics as the print). */
  previewPng: Buffer;
  params: ColorLithophaneParams;
  stats: {
    trianglesTotal: number;
    nxv: number;
    nyv: number;
    maxPanelThicknessMm: number;
    avgColorMm: number;
    /** Long edge of the decoded source photo — for the low-resolution guard. */
    sourceLongEdge: number;
  };
}

export function generateColorLithophane(
  image: Buffer,
  override?: Partial<ColorLithophaneParams>,
): ColorLithophaneResult {
  const p = { ...DEFAULT_COLOR_PARAMS, ...override };

  // Single fine grid: the C/M/Y stack carries hue + luminance together.
  const cols = Math.max(2, Math.round(p.widthMm * p.colorSamplesPerMm));
  const rows = Math.max(2, Math.round(p.heightMm * p.colorSamplesPerMm));
  const nxv = cols + 1;
  const nyv = rows + 1;

  const rgb = processImageToColor(image, nxv, nyv);
  const fields = buildColorFields(rgb, nxv, nyv, p);

  // Flat white base (LED side) + stacked colour slabs (each on the one below) +
  // a constant-thickness white cap (viewer side) sitting on the colour.
  const whiteBase = buildSlab(0, p.whiteBaseMm, 2, 2, p.widthMm, p.heightMm);
  const cyanMesh = buildSlab(p.whiteBaseMm, fields.cyanTop, nxv, nyv, p.widthMm, p.heightMm);
  const magentaMesh = buildSlab(fields.cyanTop, fields.magentaTop, nxv, nyv, p.widthMm, p.heightMm);
  const yellowMesh = buildSlab(fields.magentaTop, fields.yellowTop, nxv, nyv, p.widthMm, p.heightMm);
  const capTop = new Float32Array(fields.yellowTop.length);
  for (let k = 0; k < capTop.length; k++) capTop[k] = fields.yellowTop[k] + p.whiteCapMm;
  const capMesh = buildSlab(fields.yellowTop, capTop, nxv, nyv, p.widthMm, p.heightMm);

  // Base + cap print in ONE white filament → merge into a single white object.
  const whiteMesh = mergeMeshes(whiteBase, capMesh);

  // The white part must be a sound, correctly-wound solid (≈ w·h·(base+cap)) —
  // catches winding/geometry regressions.
  const expectedWhite = p.widthMm * p.heightMm * (p.whiteBaseMm + p.whiteCapMm);
  if (Math.abs(whiteMesh.signedVolume - expectedWhite) > expectedWhite * 0.02) {
    throw new Error(
      `White volume ${whiteMesh.signedVolume.toFixed(1)} mm³ deviates from expected ${expectedWhite.toFixed(1)} mm³ — geometry/winding error.`,
    );
  }
  // Colour slabs may be ~0 volume (a colour absent from the image) but never inverted.
  const parts = { cyan: cyanMesh, magenta: magentaMesh, yellow: yellowMesh };
  for (const [name, m] of Object.entries(parts)) {
    if (m.signedVolume < -1) {
      throw new Error(`Part "${name}" has negative volume (${m.signedVolume.toFixed(1)} mm³) — inverted winding.`);
    }
  }

  const slabs: ColorSlabs = { white: whiteMesh, cyan: cyanMesh, magenta: magentaMesh, yellow: yellowMesh };
  const threemf = buildThreeMf(slabs);
  const stls = {
    white: meshToStl(whiteMesh),
    cyan: meshToStl(cyanMesh),
    magenta: meshToStl(magentaMesh),
    yellow: meshToStl(yellowMesh),
  };
  const previewPng = renderColorPreview(fields, p);

  const trianglesTotal =
    (whiteMesh.triangles.length +
      cyanMesh.triangles.length +
      magentaMesh.triangles.length +
      yellowMesh.triangles.length) /
    3;

  let maxPanel = 0;
  let colorSum = 0;
  for (let k = 0; k < capTop.length; k++) {
    if (capTop[k] > maxPanel) maxPanel = capTop[k];
    colorSum += fields.tCyan[k] + fields.tMagenta[k] + fields.tYellow[k];
  }

  return {
    threemf,
    stls,
    previewPng,
    params: p,
    stats: {
      trianglesTotal,
      nxv,
      nyv,
      maxPanelThicknessMm: maxPanel,
      avgColorMm: colorSum / fields.yellowTop.length,
      sourceLongEdge: rgb.sourceLongEdge,
    },
  };
}

export { DEFAULT_COLOR_PARAMS, COLOR_DIMS } from "./params";
export type { ColorLithophaneParams, ColorOrientation } from "./params";
