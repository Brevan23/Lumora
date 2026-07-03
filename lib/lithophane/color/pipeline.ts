import type { ColorContent } from "./image";
import type { ColorLithophaneParams } from "./params";
import { channelThickness, srgbToLinear } from "./optics";

// Photo → per-pixel Cyan/Magenta/Yellow colorant thicknesses on a single fine
// grid, following the subtractive optics in optics.ts. Each channel's thickness
// is quantised to whole layers, with optional Floyd–Steinberg error diffusion so
// smooth gradients don't posterise into visible bands. The three tops define the
// stacked colour slabs; `whiteBaseMm` is the flat diffuser they sit on.

export interface ColorFields {
  nxv: number;
  nyv: number;
  whiteBaseMm: number;
  /** Stacked tops (mm), row-major: cyan = [whiteBase, cyanTop], magenta = */
  cyanTop: Float32Array; //   [cyanTop, magentaTop], yellow = [magentaTop, yellowTop].
  magentaTop: Float32Array;
  yellowTop: Float32Array;
  /** Quantised per-channel colorant thickness (mm) — for the preview + stats. */
  tCyan: Float32Array;
  tMagenta: Float32Array;
  tYellow: Float32Array;
}

/** Boost chroma around the pixel's own luminance (keeps brightness, adds punch). */
function saturate(r: number, g: number, b: number, s: number): [number, number, number] {
  if (s === 1) return [r, g, b];
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const f = (c: number) => Math.min(Math.max(y + (c - y) * s, 0), 1);
  return [f(r), f(g), f(b)];
}

export function buildColorFields(
  rgb: ColorContent,
  nxv: number,
  nyv: number,
  p: ColorLithophaneParams,
): ColorFields {
  const n = nxv * nyv;
  const lh = p.layerHeightMm;

  // 1) Per-channel TARGET colorant thickness, expressed in (fractional) layers.
  const layersC = new Float32Array(n);
  const layersM = new Float32Array(n);
  const layersY = new Float32Array(n);
  for (let j = 0; j < nyv; j++) {
    for (let i = 0; i < nxv; i++) {
      const dst = j * nxv + i;
      const src = j * nxv + (p.mirror ? nxv - 1 - i : i);
      const [r, g, b] = saturate(rgb.r[src], rgb.g[src], rgb.b[src], p.saturation);
      layersC[dst] = channelThickness(srgbToLinear(r), p) / lh; // cyan ← red
      layersM[dst] = channelThickness(srgbToLinear(g), p) / lh; // magenta ← green
      layersY[dst] = channelThickness(srgbToLinear(b), p) / lh; // yellow ← blue
    }
  }

  // 2) Quantise to whole layers (optionally error-diffused to hide banding).
  const tCyan = quantizeField(layersC, nxv, nyv, lh, p.dither);
  const tMagenta = quantizeField(layersM, nxv, nyv, lh, p.dither);
  const tYellow = quantizeField(layersY, nxv, nyv, lh, p.dither);

  // 3) Stack the tops on the flat white base.
  const cyanTop = new Float32Array(n);
  const magentaTop = new Float32Array(n);
  const yellowTop = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    cyanTop[k] = p.whiteBaseMm + tCyan[k];
    magentaTop[k] = cyanTop[k] + tMagenta[k];
    yellowTop[k] = magentaTop[k] + tYellow[k];
  }

  return { nxv, nyv, whiteBaseMm: p.whiteBaseMm, cyanTop, magentaTop, yellowTop, tCyan, tMagenta, tYellow };
}

/** Round a fractional-layer field to whole layers → mm. Floyd–Steinberg when dithering. */
function quantizeField(
  layers: Float32Array,
  w: number,
  h: number,
  lh: number,
  dither: boolean,
): Float32Array {
  const out = new Float32Array(w * h);
  if (!dither) {
    for (let k = 0; k < layers.length; k++) {
      const nLayers = Math.max(0, Math.round(layers[k]));
      out[k] = nLayers * lh;
    }
    return out;
  }
  const err = Float32Array.from(layers);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const want = err[i];
      const got = Math.max(0, Math.round(want));
      out[i] = got * lh;
      const e = want - got;
      if (x + 1 < w) err[i + 1] += (e * 7) / 16;
      if (y + 1 < h) {
        if (x > 0) err[i + w - 1] += (e * 3) / 16;
        err[i + w] += (e * 5) / 16;
        if (x + 1 < w) err[i + w + 1] += (e * 1) / 16;
      }
    }
  }
  return out;
}
