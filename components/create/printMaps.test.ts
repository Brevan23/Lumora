import { describe, expect, it } from "vitest";
import { generateColorLithophane } from "@/lib/lithophane/color";
import { generateLithophane } from "@/lib/lithophane";
import { encodeGrayPng, encodeRgbPng } from "@/lib/lithophane/png";
import { COLOR_DIMS, DEFAULT_COLOR_PARAMS } from "@/lib/lithophane/color/params";
import { buildColorFields } from "@/lib/lithophane/color/pipeline";
import { renderColorPreviewRgb } from "@/lib/lithophane/color/preview-core";
import { renderColorPreview } from "@/lib/lithophane/color/preview";
import { fixtureJpeg } from "@/lib/lithophane/color/__tests__/fixture";
import { computePrintMaps } from "./printMaps";

const jpeg = fixtureJpeg();

describe("computePrintMaps matches the production generators", () => {
  for (const orientation of ["portrait", "landscape"] as const) {
    it(`full colour (${orientation}): identical preview pixels and stack heights`, () => {
      const maps = computePrintMaps(new Uint8Array(jpeg), orientation);
      const prod = generateColorLithophane(jpeg, COLOR_DIMS[orientation]);
      // Byte-identical to the production preview.png.
      const ours = encodeRgbPng(maps.color.nxv, maps.color.nyv, maps.color.litRgb);
      expect(ours.equals(prod.previewPng)).toBe(true);
      expect(maps.color.nxv).toBe(prod.stats.nxv);
      expect(maps.color.nyv).toBe(prod.stats.nyv);
      expect(maps.color.maxMm).toBeCloseTo(prod.stats.maxPanelThicknessMm, 5);
      // avgColorMm = mean(C+M+Y) = mean(surface) - base - cap.
      let sum = 0;
      for (const v of maps.color.surfaceMm) sum += v;
      const p = DEFAULT_COLOR_PARAMS;
      expect(sum / maps.color.surfaceMm.length - p.whiteBaseMm - p.whiteCapMm).toBeCloseTo(
        prod.stats.avgColorMm,
        4,
      );
    });

    it(`standard (${orientation}): identical thickness field to the STL generator`, async () => {
      const maps = computePrintMaps(new Uint8Array(jpeg), orientation);
      const prod = await generateLithophane(jpeg, COLOR_DIMS[orientation]);
      // Production's preview.png is the thickness field, picture-up, /maxMm*255.
      const { nx, ny, thicknessMm, maxMm } = maps.mono;
      const gray = new Uint8Array(nx * ny);
      const inv = 255 / maxMm;
      for (let k = 0; k < gray.length; k++) {
        gray[k] = Math.min(255, Math.max(0, Math.round(thicknessMm[k] * inv)));
      }
      expect(encodeGrayPng(nx, ny, gray).equals(prod.previewPng)).toBe(true);
      expect(maps.mono.minMm).toBe(0.8);
      expect(maps.mono.maxMm).toBe(3.0);
    });
  }
});

/** Solid-colour JPEG-free fields: what the printer predicts for one colour. */
function solidPreview(rgb: [number, number, number]): [number, number, number] {
  const nxv = 9;
  const nyv = 9;
  const n = nxv * nyv;
  const content = {
    width: nxv,
    height: nyv,
    r: new Float32Array(n).fill(rgb[0] / 255),
    g: new Float32Array(n).fill(rgb[1] / 255),
    b: new Float32Array(n).fill(rgb[2] / 255),
    sourceLongEdge: 9,
  };
  // No dither so a flat colour stays flat; production defaults otherwise.
  const p = { ...DEFAULT_COLOR_PARAMS, dither: false };
  const fields = buildColorFields(content, nxv, nyv, p);
  const ours = renderColorPreviewRgb(fields, p);
  // The browser shows exactly these bytes; check them against lib's PNG path.
  expect(encodeRgbPng(nxv, nyv, ours).equals(renderColorPreview(fields, p))).toBe(true);
  const c = 4 * nxv + 4;
  return [ours[c * 3], ours[c * 3 + 1], ours[c * 3 + 2]];
}

describe("full-colour compositing for known colours equals lib's preview", () => {
  const cases: [string, [number, number, number]][] = [
    ["red", [255, 0, 0]],
    ["green", [0, 255, 0]],
    ["blue", [0, 0, 255]],
    ["white", [255, 255, 255]],
    ["black", [0, 0, 0]],
    ["mid-grey", [128, 128, 128]],
    ["skin tone", [224, 172, 140]],
  ];
  for (const [name, rgb] of cases) {
    it(name, () => {
      const [r, g, b] = solidPreview(rgb);
      // Sanity on the physics, not just equality: hue survives, black stays dark.
      if (name === "red") expect(r).toBeGreaterThan(g + 40);
      if (name === "green") expect(g).toBeGreaterThan(r + 20);
      if (name === "blue") expect(b).toBeGreaterThan(r + 20);
      if (name === "white") expect(Math.min(r, g, b)).toBeGreaterThan(230);
      if (name === "black") expect(Math.max(r, g, b)).toBeLessThan(110);
      if (name === "mid-grey") expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThan(6);
      if (name === "skin tone") expect(r).toBeGreaterThan(b);
    });
  }
});

import { encode } from "jpeg-js";
import { computeColorPreviewHi } from "./printMaps";

function solidJpeg(rgb: [number, number, number], w = 120, h = 90): Uint8Array {
  const data = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set([...rgb, 255], i * 4);
  return new Uint8Array(encode({ data, width: w, height: h }, 95).data);
}

/** Left half black, right half white: one hard vertical edge. */
function edgeJpeg(w = 400, h = 300): Uint8Array {
  const data = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = x < w / 2 ? 0 : 255;
      data.set([v, v, v, 255], (y * w + x) * 4);
    }
  return new Uint8Array(encode({ data, width: w, height: h }, 100).data);
}

describe("screen-resolution full-colour preview", () => {
  const colours: [number, number, number][] = [
    [224, 172, 140],
    [200, 40, 40],
    [40, 160, 60],
    [128, 128, 128],
  ];
  for (const c of colours) {
    it(`same colour as the print-grid preview on a flat patch (${c.join(",")})`, () => {
      const jpeg = solidJpeg(c);
      const lo = computePrintMaps(jpeg, "landscape").color;
      const hi = computeColorPreviewHi(jpeg, "landscape", 900);
      const at = (rgb: Uint8Array, w: number, h: number) => {
        const k = (Math.floor(h / 2) * w + Math.floor(w / 2)) * 3;
        return [rgb[k], rgb[k + 1], rgb[k + 2]];
      };
      const a = at(lo.litRgb, lo.nxv, lo.nyv);
      const b = at(hi.rgb, hi.width, hi.height);
      // The print grid dithers whole 0.1 mm layers; the screen path uses the
      // continuous thickness, so allow a few levels for the layer rounding.
      for (let i = 0; i < 3; i++) expect(Math.abs(a[i] - b[i])).toBeLessThanOrEqual(4);
    });
  }

  it("keeps a hard edge sharp (sharpness regression)", () => {
    const jpeg = edgeJpeg();
    const widthMm = 144;
    /** 10%..90% transition width across the edge, in mm, on the middle row. */
    const edgeWidthMm = (rgb: Uint8Array, w: number, h: number) => {
      const row = Math.floor(h / 2) * w;
      const g = (x: number) => rgb[(row + x) * 3 + 1];
      const lo = g(Math.floor(w * 0.2));
      const hiV = g(Math.floor(w * 0.8));
      const t10 = lo + (hiV - lo) * 0.1;
      const t90 = lo + (hiV - lo) * 0.9;
      let x10 = 0;
      let x90 = 0;
      for (let x = 0; x < w; x++) {
        if (!x10 && g(x) >= t10) x10 = x;
        if (!x90 && g(x) >= t90) x90 = x;
      }
      return { mm: ((x90 - x10) * widthMm) / w, contrast: hiV - lo };
    };
    const lo = computePrintMaps(jpeg, "landscape").color;
    const hi = computeColorPreviewHi(jpeg, "landscape", 1600);
    const eLo = edgeWidthMm(lo.litRgb, lo.nxv, lo.nyv);
    const eHi = edgeWidthMm(hi.rgb, hi.width, hi.height);
    expect(eHi.contrast).toBeGreaterThan(150); // black stays dark, white stays bright
    expect(eHi.mm).toBeLessThan(0.45); // crisp at screen size (scatter x0.25)
    expect(eHi.mm).toBeLessThan(eLo.mm * 0.7); // clearly sharper than the 2/mm grid
  });
});
