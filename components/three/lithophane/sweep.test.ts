import { describe, expect, it } from "vitest";
import { growAt } from "./sweep";

describe("growAt (print sweep)", () => {
  it("is flat at the start and fully grown at the end, for every row", () => {
    for (let v = 0; v <= 1; v += 0.05) {
      expect(growAt(v, 0)).toBe(0);
      expect(growAt(v, 1)).toBe(1);
    }
  });

  it("builds from the bottom up", () => {
    expect(growAt(0.1, 0.4)).toBeGreaterThan(growAt(0.6, 0.4));
    expect(growAt(0.9, 0.4)).toBe(0);
  });

  it("never shrinks a row as progress advances", () => {
    for (let v = 0; v <= 1; v += 0.1) {
      let prev = 0;
      for (let p = 0; p <= 1; p += 0.01) {
        const g = growAt(v, p);
        expect(g).toBeGreaterThanOrEqual(prev - 1e-12);
        prev = g;
      }
    }
  });
});
