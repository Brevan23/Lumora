import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { generateColorLithophane } from "../index";
import { COLOR_DIMS } from "../params";
import { fixtureJpeg } from "./fixture";

const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");

/**
 * Golden hashes of the production colour pipeline's outputs for a fixed fixture,
 * recorded BEFORE the preview refactor. Any behaviour change in lib/ breaks this.
 */
describe("colour pipeline output is unchanged (golden)", () => {
  for (const orientation of ["portrait", "landscape"] as const) {
    it(orientation, () => {
      const r = generateColorLithophane(fixtureJpeg(), COLOR_DIMS[orientation]);
      const got = {
        preview: sha(r.previewPng),
        threemf: sha(r.threemf),
        white: sha(r.stls.white),
        cyan: sha(r.stls.cyan),
        magenta: sha(r.stls.magenta),
        yellow: sha(r.stls.yellow),
      };
      expect(got).toEqual(GOLDEN[orientation]);
    });
  }
});

const GOLDEN: Record<"portrait" | "landscape", Record<string, string>> = {
  "portrait": {
    "preview": "bbfdd3fb611eddbaadd63411de306bccc347a83b472a2f6d15d3bf6528c1d78b",
    "threemf": "66774d819cbecf37b1a73a4b3b57d9a694ddfc5143b8afc6bd940ca2acf3bf43",
    "white": "6db8722f340ccb0ebf62de0f65ec442c59c9b72545cdb60096e58e55afc9978a",
    "cyan": "916f499df45b0ff02810dc4de39480963018cfe474f0040ad8bd8af1b393351f",
    "magenta": "3ccc60a9bc0b6042c418995549f171e620e8bb3f47e373264416df75be0873b3",
    "yellow": "e2b5e84521452724777879927d68f1534884ec56f9b6eea9edd84e8b3d2a4fec"
  },
  "landscape": {
    "preview": "d5cf06f80a6391558a792d840cfa91c169740f56fa4522c35033878b96395595",
    "threemf": "a1efe278c52382c1f2d45e2d16b0119aedeac47450cf65db9f54e3579cac30b3",
    "white": "b24f7567fad6c48dc8e114cddd1cb36dbf3cd4eeebb89dfaaa263eee6395b135",
    "cyan": "bddaf879a7f91ebd573a1958ef38ac2564ce3e3f8a264eabdbdd6460f5f82451",
    "magenta": "8bc4048440bed09824c1d92c6386d78376247024a652dcf84eca733fafdc038d",
    "yellow": "ec0cf073609ad198b631d8bef7da6a0e838d61a2b17e3a37d4017e936f35a5c3"
  }
};
