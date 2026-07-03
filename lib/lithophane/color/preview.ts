import { encodeRgbPng } from "../png";
import type { ColorFields } from "./pipeline";
import type { ColorLithophaneParams } from "./params";
import { transmit, exposureGain, toDisplayByte, totalWhiteMm } from "./optics";

// HONEST lit-appearance preview: runs the SAME subtractive optics the geometry
// was built from (optics.ts) over the actual quantised colorant thicknesses, so
// what you see here is what the backlit print should look like — not an
// idealised mask. Brightness/hue both come from the C/M/Y stack sandwiched in
// white; a global exposure gain mimics setting the LED level. The white cap
// scatters light laterally, so we blur (in linear light) by a sigma that scales
// with the cap thickness — that's the "blending" the white top adds.

/** Separable Gaussian blur over a single linear-light channel, clamp-to-edge. */
function blur(src: Float32Array, w: number, h: number, sigma: number): Float32Array {
  if (sigma < 0.35) return src;
  const r = Math.max(1, Math.ceil(3 * sigma));
  const k = new Float32Array(2 * r + 1);
  let sum = 0;
  for (let t = -r; t <= r; t++) { const e = Math.exp(-(t * t) / (2 * sigma * sigma)); k[t + r] = e; sum += e; }
  for (let t = 0; t < k.length; t++) k[t] /= sum;
  const tmp = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    for (let t = -r; t <= r; t++) { let xx = x + t; if (xx < 0) xx = 0; else if (xx >= w) xx = w - 1; s += src[y * w + xx] * k[t + r]; }
    tmp[y * w + x] = s;
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    for (let t = -r; t <= r; t++) { let yy = y + t; if (yy < 0) yy = 0; else if (yy >= h) yy = h - 1; s += tmp[yy * w + x] * k[t + r]; }
    out[y * w + x] = s;
  }
  return out;
}

export function renderColorPreview(
  fields: ColorFields,
  p: ColorLithophaneParams,
): Buffer {
  const { nxv, nyv, tCyan, tMagenta, tYellow } = fields;
  const n = nxv * nyv;
  const white = totalWhiteMm(p);
  const gain = exposureGain(p);

  // Per-pixel transmitted LINEAR rgb. Brightness from total white; desaturation
  // from the viewer-side cap only (the base can't desaturate — see optics.ts).
  const R = new Float32Array(n), G = new Float32Array(n), B = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const [r, g, b] = transmit(tCyan[i], tMagenta[i], tYellow[i], white, p.whiteCapMm, p);
    R[i] = r; G[i] = g; B[i] = b;
  }

  // Lateral diffusion from the white cap → blends adjacent colours (in linear light).
  const sigma = 1.5 * p.whiteCapMm * p.colorSamplesPerMm; // mm → grid px
  const Rb = blur(R, nxv, nyv, sigma), Gb = blur(G, nxv, nyv, sigma), Bb = blur(B, nxv, nyv, sigma);

  const rgb = new Uint8Array(n * 3);
  for (let i = 0; i < n; i++) {
    const o = i * 3;
    rgb[o] = toDisplayByte(Rb[i], gain);
    rgb[o + 1] = toDisplayByte(Gb[i], gain);
    rgb[o + 2] = toDisplayByte(Bb[i], gain);
  }
  return encodeRgbPng(nxv, nyv, rgb);
}
