import { describe, expect, it } from "vitest";
import { computeHeightfield, gridSize, luminanceOf } from "./heightfield";

function solid(width: number, height: number, rgb: [number, number, number]) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data.set([...rgb, 255], i * 4);
  }
  return { width, height, data };
}

const OPTS = { resolution: 8, minThickness: 0.8, maxThickness: 3 };

describe("luminanceOf", () => {
  it("uses Rec. 709 weights", () => {
    expect(luminanceOf(255, 255, 255)).toBeCloseTo(1);
    expect(luminanceOf(0, 0, 0)).toBe(0);
    expect(luminanceOf(0, 255, 0)).toBeCloseTo(0.7152);
  });
});

describe("gridSize", () => {
  it("puts the resolution on the longer side and keeps the aspect", () => {
    expect(gridSize(400, 200, 100)).toEqual({ cols: 100, rows: 50 });
    expect(gridSize(300, 600, 160)).toEqual({ cols: 80, rows: 160 });
  });
  it("never goes below 2 x 2", () => {
    expect(gridSize(1000, 1, 4)).toEqual({ cols: 4, rows: 2 });
  });
});

describe("computeHeightfield", () => {
  it("makes dark pixels thick and light pixels thin by default", () => {
    const black = computeHeightfield(solid(16, 16, [0, 0, 0]), OPTS);
    const white = computeHeightfield(solid(16, 16, [255, 255, 255]), OPTS);
    expect(black.heights.every((h) => Math.abs(h - 3) < 1e-6)).toBe(true);
    expect(white.heights.every((h) => Math.abs(h - 0.8) < 1e-6)).toBe(true);
  });

  it("flips the mapping when invert is false", () => {
    const black = computeHeightfield(solid(4, 4, [0, 0, 0]), { ...OPTS, invert: false });
    expect(black.heights[0]).toBeCloseTo(0.8);
  });

  it("box-filters a split image and keeps row 0 at the top", () => {
    // Top half white, bottom half black, 8 x 8 -> 2 x 2 grid.
    const img = solid(8, 8, [255, 255, 255]);
    for (let i = 32 * 4; i < img.data.length; i += 4) img.data.set([0, 0, 0, 255], i);
    const hf = computeHeightfield(img, { ...OPTS, resolution: 2 });
    expect(hf.cols).toBe(2);
    expect(hf.rows).toBe(2);
    expect(Array.from(hf.luminance)).toEqual([1, 1, 0, 0].map((v) => expect.closeTo(v)));
    expect(hf.heights[0]).toBeCloseTo(0.8);
    expect(hf.heights[3]).toBeCloseTo(3);
  });

  it("averages mid-grey to the middle thickness", () => {
    const hf = computeHeightfield(solid(10, 10, [128, 128, 128]), OPTS);
    const lum = 128 / 255;
    expect(hf.heights[0]).toBeCloseTo(0.8 + (1 - lum) * 2.2, 5);
  });

  it("adds a flat rim at max thickness when border is set", () => {
    const hf = computeHeightfield(solid(40, 40, [255, 255, 255]), {
      ...OPTS,
      resolution: 40,
      border: 0.05,
    });
    expect(hf.borderCells).toBe(2);
    const at = (x: number, y: number) => hf.heights[y * hf.cols + x];
    // Every edge cell is max thickness: a perfectly straight silhouette.
    for (let i = 0; i < 40; i++) {
      expect(at(i, 0)).toBeCloseTo(3);
      expect(at(0, i)).toBeCloseTo(3);
      expect(at(39, i)).toBeCloseTo(3);
      expect(at(i, 39)).toBeCloseTo(3);
    }
    expect(at(1, 20)).toBeCloseTo(3);
    expect(at(2, 20)).toBeCloseTo(0.8); // relief starts inside the rim
  });

  it("rejects bad input", () => {
    expect(() =>
      computeHeightfield({ width: 2, height: 2, data: new Uint8ClampedArray(4) }, OPTS),
    ).toThrow();
    expect(() =>
      computeHeightfield(solid(2, 2, [0, 0, 0]), { ...OPTS, minThickness: 4 }),
    ).toThrow();
  });
});
