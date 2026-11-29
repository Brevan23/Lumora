import { describe, expect, it } from "vitest";
import { heightfieldFromPrint, resampleField } from "./printField";

describe("resampleField", () => {
  it("keeps corners and is exact at the same size", () => {
    const src = Float32Array.from([1, 2, 3, 4, 5, 6]); // 3 x 2
    expect(Array.from(resampleField(src, 3, 2, 3, 2))).toEqual([1, 2, 3, 4, 5, 6]);
    const up = resampleField(src, 3, 2, 5, 3);
    expect(up[0]).toBe(1);
    expect(up[4]).toBe(3);
    expect(up[10]).toBe(4);
    expect(up[14]).toBe(6);
    expect(up[7]).toBeCloseTo(3.5); // centre = mean of the 2 x 2 middle
  });
});

describe("heightfieldFromPrint", () => {
  it("converts mm to scene units and adds the rim", () => {
    const src = new Float32Array(16).fill(1);
    const hf = heightfieldFromPrint(src, 4, 4, 20, 20, 0.5, 0.8, 3, 0.05, 3);
    expect(hf.borderCells).toBe(1);
    expect(hf.heights[0]).toBeCloseTo(1.5); // rim = 3 mm * 0.5
    expect(hf.heights[10 * 20 + 10]).toBeCloseTo(0.5); // 1 mm * 0.5
    expect(hf.minThickness).toBeCloseTo(0.4);
  });
});
