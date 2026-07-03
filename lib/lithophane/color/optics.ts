// Shared subtractive-color optics for the CMY+White lithophane — used BOTH to
// design the geometry (image → colorant thickness) and to render the preview
// (thickness → predicted lit appearance). One source of truth so the preview
// can never disagree with the print.
//
// Model (base-10 densities, mm). Backlight = flat white, intensity 1, entering
// the LED side. Light passes the white base (brightness attenuation only — it
// diffuses a still-uniform backlight, so it cannot desaturate per-pixel colour),
// the C/M/Y colorants (each absorbs its complementary channel), then the white
// CAP on the viewer side (brightness attenuation AND scatter — it re-scatters
// already-coloured light toward its own luminance, so ONLY the cap desaturates):
//   brightness: T_bright = 10^(-kWhite · t_whiteTotal)     (base + cap)
//   colour:     T_red = 10^(-kColor · t_cyan)  (cyan absorbs red), etc.
//   scatter:    s = 1 − 10^(-kScatter · t_cap)             (CAP thickness only)
// Verified in scripts/color-spike.ts to reproduce the washed-out failure of the
// old design and the saturated result of this one.

import type { ColorLithophaneParams } from "./params";

export const srgbToLinear = (s: number): number =>
  s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);

export const linearToSrgb = (l: number): number => {
  const v = l < 0 ? 0 : l > 1 ? 1 : l;
  return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
};

/**
 * Target colorant thickness (mm, pre-quantisation) for one channel: linear
 * transmittance → optical density → thickness. Bright channel → ~0 (lets its
 * light through); dark channel → up to maxMm of colorant.
 */
export function channelThickness(
  linear: number,
  p: ColorLithophaneParams,
): number {
  const T = Math.min(Math.max(linear, p.tMinTransmit), 1);
  const density = -Math.log10(T); // base-10 optical density
  const t = density / p.kColor;
  return t < 0 ? 0 : t > p.maxColorMmPerChannel ? p.maxColorMmPerChannel : t;
}

/** Total constant white in the light path (base + cap), mm. */
export const totalWhiteMm = (p: ColorLithophaneParams): number =>
  p.whiteBaseMm + p.whiteCapMm;

/**
 * Predicted lit appearance for one pixel. `brightWhiteMm` (base+cap) drives the
 * overall brightness attenuation; `scatterWhiteMm` (the viewer-side cap ONLY)
 * drives the desaturation — the base sits before the colorants and diffuses a
 * still-uniform backlight, so it can't pull the emergent colour toward gray.
 * Returns LINEAR rgb (apply an exposure gain then linearToSrgb to display).
 */
export function transmit(
  tc: number,
  tm: number,
  ty: number,
  brightWhiteMm: number,
  scatterWhiteMm: number,
  p: ColorLithophaneParams,
): [number, number, number] {
  const wt = Math.pow(10, -p.kWhite * brightWhiteMm);
  let R = wt * Math.pow(10, -p.kColor * tc);
  let G = wt * Math.pow(10, -p.kColor * tm);
  let B = wt * Math.pow(10, -p.kColor * ty);
  const s = 1 - Math.pow(10, -p.kScatter * scatterWhiteMm); // cap scatter → desaturation
  const Y = 0.2126 * R + 0.7152 * G + 0.0722 * B;
  R += s * (Y - R);
  G += s * (Y - G);
  B += s * (Y - B);
  return [R, G, B];
}

/** Exposure gain so a no-colorant (brightest) pixel renders ~white. */
export function exposureGain(p: ColorLithophaneParams): number {
  const [R] = transmit(0, 0, 0, totalWhiteMm(p), p.whiteCapMm, p);
  return 0.95 / Math.max(R, 1e-4);
}

/** Display helper: linear rgb + gain → 0..255 sRGB byte. */
export function toDisplayByte(linear: number, gain: number): number {
  return Math.round(linearToSrgb(linear * gain) * 255);
}
