// OPTICS SPIKE — not shipped. Renders an HONEST simulation of the *printed*
// panel (Beer–Lambert light transport through the real layer stack) for the
// current design and several candidate redesigns, so we can judge color BEFORE
// rebuilding any geometry. Run: node_modules/.bin/tsx scripts/color-spike.ts
import { mkdirSync, writeFileSync, readFileSync } from "fs";
import { join } from "path";
import { encodeRgbPng } from "../lib/lithophane/png";
import { processImageToColor } from "../lib/lithophane/color/image";

const OUT =
  "C:/Users/tooos/AppData/Local/Temp/claude/C--Users-tooos-desktop-frames/aa6edd74-e0e6-4d32-88c7-ce87040d5918/scratchpad/spike";
mkdirSync(OUT, { recursive: true });

// ---- color-space helpers ----
const s2l = (s: number): number => (s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4));
const l2s = (l: number): number => {
  l = l < 0 ? 0 : l > 1 ? 1 : l;
  return l <= 0.0031308 ? 12.92 * l : 1.055 * Math.pow(l, 1 / 2.4) - 0.055;
};
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const P10 = (x: number) => Math.pow(10, x);

// ---- honest print optics (base-10 densities per mm) ----
const KW = 0.5;    // white brightness attenuation /mm
const KSC = 0.34;  // white scatter -> desaturation /mm
const KC = 1.5;    // colorant absorption /mm (C absorbs R, M->G, Y->B)
const LAYER = 0.1;

interface Px { tc: number; tm: number; ty: number; tw: number }

// Given colorant thicknesses + total white in the light path, return LINEAR rgb
// (backlight intensity 1). White both attenuates (brightness) and scatters
// (desaturates) — that scatter is what "washes out" thick-white designs.
function transmit(px: Px): [number, number, number] {
  const wt = P10(-KW * px.tw);
  let R = wt * P10(-KC * px.tc);
  let G = wt * P10(-KC * px.tm);
  let B = wt * P10(-KC * px.ty);
  const s = 1 - P10(-KSC * px.tw);
  const Y = 0.2126 * R + 0.7152 * G + 0.0722 * B;
  R += s * (Y - R); G += s * (Y - G); B += s * (Y - B);
  return [R, G, B];
}

const quant = (t: number): number => {
  let n = Math.round(t / LAYER);
  if (n <= 0) return 0;
  return n * LAYER;
};

// ================= DESIGNS: sRGB pixel -> Px (layer stack) =================

// A) CURRENT: coarse band-fit CMY embedded under a thick variable white relief.
function designCurrent(r: number, g: number, b: number): Px {
  const band = 0.5, WB = 0.8;
  const colorant = (v: number) => clamp(1 - v, 0, 1); // straight from sRGB
  let tc = colorant(r) * band, tm = colorant(g) * band, ty = colorant(b) * band;
  const sum = tc + tm + ty;
  if (sum > band && sum > 0) { const k = band / sum; tc *= k; tm *= k; ty *= k; }
  tc = quant(tc); tm = quant(tm); ty = quant(ty);
  const lum = Math.pow(0.299 * r + 0.587 * g + 0.114 * b, 1.2); // mono relief gamma
  const relief = 0.1 + 1.9 * (1 - lum);
  const tw = (WB - (tc + tm + ty)) + relief; // white above+below the embedded color
  return { tc, tm, ty, tw };
}

// Proper subtractive: linear light -> per-channel density -> thickness.
function cmyFromLinear(lr: number, lg: number, lb: number, tmax: number): [number, number, number] {
  const Tmin = 0.045;
  const D = (t: number) => -Math.log10(clamp(t, Tmin, 1)) / KC;
  return [
    clamp(quant(D(lr)), 0, tmax),
    clamp(quant(D(lg)), 0, tmax),
    clamp(quant(D(lb)), 0, tmax),
  ];
}

// B) PROPOSED-const: fine density CMY carries hue AND brightness; white is a
//    thin CONSTANT diffuser (base+cap). No thick relief -> no wash.
function designConstWhite(r: number, g: number, b: number): Px {
  const lr = s2l(r), lg = s2l(g), lb = s2l(b);
  const [tc, tm, ty] = cmyFromLinear(lr, lg, lb, 1.4);
  return { tc, tm, ty, tw: 1.0 };
}

// C) PROPOSED-relief: fine density CMY + a MODEST variable white relief for
//    highlight punch (thin in bright areas), + thin cap. Balanced so color survives.
function designModestRelief(r: number, g: number, b: number): Px {
  const lr = s2l(r), lg = s2l(g), lb = s2l(b);
  const [tc, tm, ty] = cmyFromLinear(lr, lg, lb, 1.2);
  const Ylin = 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
  const Lp = Math.pow(Ylin, 1 / 2.4); // perceptual brightness
  const relief = 0.15 + 1.0 * (1 - Lp); // 0.15 (bright) .. 1.15 (dark)
  return { tc, tm, ty, tw: 0.35 + relief }; // + constant base 0.35
}

// D) FINAL candidate: thin bright white base (0.5) so highlights pop + fine
//    density CMY (brightness+hue) + thin white cap (0.25) so it reads neutral
//    when off. Dithering (in renderPhotoDithered) removes layer banding.
const D_BASE = 0.5, D_CAP = 0.25, D_TMAX = 1.3;
function designFinal(r: number, g: number, b: number): Px {
  const lr = s2l(r), lg = s2l(g), lb = s2l(b);
  const [tc, tm, ty] = cmyFromLinear(lr, lg, lb, D_TMAX);
  return { tc, tm, ty, tw: D_BASE + D_CAP };
}

type Design = (r: number, g: number, b: number) => Px;
const DESIGNS: Record<string, Design> = {
  A_current: designCurrent,
  B_constWhite: designConstWhite,
  C_modestRelief: designModestRelief,
  D_final: designFinal,
};

// Final design, but with Floyd–Steinberg error diffusion on each channel's
// LAYER COUNT so smooth gradients don't posterize into bands.
function renderPhotoDithered(spm: number): void {
  const jpeg = readFileSync(join(process.cwd(), "_qa", "test.jpg"));
  const gw = Math.round(108 * spm), gh = Math.round(144 * spm);
  const c = processImageToColor(jpeg, gw, gh);
  const Tmin = 0.045;
  const rawLayers = (lin: number) => clamp(-Math.log10(clamp(lin, Tmin, 1)) / KC, 0, D_TMAX) / LAYER;
  const chans = [c.r, c.g, c.b].map((arr) => {
    const target = new Float32Array(gw * gh);
    for (let i = 0; i < arr.length; i++) target[i] = rawLayers(s2l(arr[i]));
    // Floyd–Steinberg over the layer-count field
    const q = new Float32Array(gw * gh);
    const err = Float32Array.from(target);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const i = y * gw + x;
      const want = err[i];
      const got = Math.max(0, Math.round(want));
      q[i] = got * LAYER;
      const e = want - got;
      if (x + 1 < gw) err[i + 1] += (e * 7) / 16;
      if (y + 1 < gh) { if (x > 0) err[i + gw - 1] += (e * 3) / 16; err[i + gw] += (e * 5) / 16; if (x + 1 < gw) err[i + gw + 1] += (e * 1) / 16; }
    }
    return q;
  });
  const gain = exposure(designFinal);
  const rgb = new Uint8Array(gw * gh * 3);
  for (let i = 0; i < gw * gh; i++) {
    const [lR, lG, lB] = transmit({ tc: chans[0][i], tm: chans[1][i], ty: chans[2][i], tw: D_BASE + D_CAP });
    rgb[i * 3] = Math.round(l2s(lR * gain) * 255);
    rgb[i * 3 + 1] = Math.round(l2s(lG * gain) * 255);
    rgb[i * 3 + 2] = Math.round(l2s(lB * gain) * 255);
  }
  writeFileSync(join(OUT, `photo_D_dithered.png`), encodeRgbPng(gw, gh, rgb));
}

// auto-exposure so a pure-white pixel renders ~white (mimics setting LED level)
function exposure(d: Design): number {
  const [R] = transmit(d(1, 1, 1));
  return 0.95 / Math.max(R, 1e-4);
}

// ================= swatch chart: target | simulated =================
const SW: [string, number, number, number][] = [
  ["red", 230, 30, 30], ["green", 40, 180, 60], ["blue", 40, 60, 210], ["cyan", 0, 190, 200],
  ["magenta", 220, 40, 180], ["yellow", 240, 220, 30], ["white", 245, 245, 245], ["black", 15, 15, 15],
  ["gray50", 128, 128, 128], ["orange", 245, 140, 20], ["skinL", 241, 194, 167], ["skinM", 198, 134, 101],
  ["sky", 90, 150, 225], ["grass", 80, 150, 60], ["skinD", 120, 80, 55], ["pink", 240, 150, 185],
];

function renderChart(name: string, d: Design): void {
  const cols = 4, rows = 4, cell = 90, W = cols * cell, H = rows * cell;
  const gain = exposure(d);
  const rgb = new Uint8Array(W * H * 3);
  for (let k = 0; k < SW.length; k++) {
    const [, R0, G0, B0] = SW[k];
    const [lR, lG, lB] = transmit(d(R0 / 255, G0 / 255, B0 / 255));
    const sR = Math.round(l2s(lR * gain) * 255), sG = Math.round(l2s(lG * gain) * 255), sB = Math.round(l2s(lB * gain) * 255);
    const cx = (k % cols) * cell, cy = ((k / cols) | 0) * cell;
    for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) {
      const left = x < cell / 2; // left half target, right half simulated
      const o = ((cy + y) * W + (cx + x)) * 3;
      rgb[o] = left ? R0 : sR; rgb[o + 1] = left ? G0 : sG; rgb[o + 2] = left ? B0 : sB;
    }
  }
  writeFileSync(join(OUT, `chart_${name}.png`), encodeRgbPng(W, H, rgb));
}

// ================= real photo (test.jpg gradient) =================
function renderPhoto(name: string, d: Design, spm: number): void {
  const jpeg = readFileSync(join(process.cwd(), "_qa", "test.jpg"));
  const gw = Math.round(108 * spm), gh = Math.round(144 * spm); // portrait grid at spm samples/mm
  const c = processImageToColor(jpeg, gw, gh);
  const gain = exposure(d);
  const rgb = new Uint8Array(gw * gh * 3);
  for (let i = 0; i < gw * gh; i++) {
    const [lR, lG, lB] = transmit(d(c.r[i], c.g[i], c.b[i]));
    rgb[i * 3] = Math.round(l2s(lR * gain) * 255);
    rgb[i * 3 + 1] = Math.round(l2s(lG * gain) * 255);
    rgb[i * 3 + 2] = Math.round(l2s(lB * gain) * 255);
  }
  writeFileSync(join(OUT, `photo_${name}.png`), encodeRgbPng(gw, gh, rgb));
}

for (const [name, d] of Object.entries(DESIGNS)) {
  renderChart(name, d);
  // A prints color coarse (0.8mm ~1.25/mm); others fine (2.5/mm). Shows blend difference.
  renderPhoto(name, d, name === "A_current" ? 1.25 : 2.5);
}
renderPhotoDithered(2.5);
console.log("wrote charts + photos to", OUT);
console.log("swatch = LEFT half target color, RIGHT half simulated print");
