import { describe, expect, it } from "vitest";
import { COLOR_UPCHARGE_CENTS, PLATE_ONLY_PRICE_CENTS, PRICE_CENTS } from "@/lib/constants";
import { frameLabel, productName } from "@/lib/pricing";
import { totalCents } from "./price";
import {
  SPIN,
  clampZoom,
  flingFromRelease,
  initialSpin,
  releaseVelocity,
  rubberBand,
  stepSpin,
} from "./spin";
import { EVOLVE, evolvePose } from "./evolve";
import { createPlateMaterial } from "@/components/three/lithophane/material";

describe("totalCents", () => {
  it("matches the old order button: base price, +upcharge for full colour", () => {
    expect(totalCents("standard")).toBe(PRICE_CENTS);
    expect(totalCents("color")).toBe(PRICE_CENTS + COLOR_UPCHARGE_CENTS);
  });

  it("prices plate only at $30, keeping the colour upcharge", () => {
    expect(PLATE_ONLY_PRICE_CENTS).toBe(3000);
    expect(totalCents("standard", "none")).toBe(3000);
    expect(totalCents("color", "none")).toBe(3000 + COLOR_UPCHARGE_CENTS);
    expect(totalCents("standard", "black")).toBe(PRICE_CENTS);
  });

  it("names and labels plate-only orders so they are never framed by mistake", () => {
    expect(productName("standard", "black")).toBe("Custom Photo Lithophane");
    expect(productName("standard", "none")).toBe("Custom Photo Lithophane (Plate only, no frame)");
    expect(productName("color", "none")).toBe("Custom Photo Lithophane (Full colour, Plate only, no frame)");
    expect(frameLabel("none")).toBe("Plate only (no frame)");
    expect(frameLabel("black")).toBe("Black frame");
    expect(frameLabel(null)).toBe("Black frame");
  });
});

describe("rubberBand", () => {
  it("is the identity inside the limit", () => {
    expect(rubberBand(0.2, 0.3)).toBe(0.2);
    expect(rubberBand(-0.3, 0.3)).toBe(-0.3);
  });
  it("resists past the limit, stays monotonic and never passes 2x the limit", () => {
    let prev = 0.3;
    for (let x = 0.31; x < 20; x += 0.25) {
      const b = rubberBand(x, 0.3);
      expect(b).toBeGreaterThan(prev);
      expect(b).toBeLessThan(0.6);
      expect(b).toBeLessThan(x);
      prev = b;
    }
    expect(rubberBand(-1, 0.3)).toBeCloseTo(-rubberBand(1, 0.3));
  });
});

describe("releaseVelocity", () => {
  it("measures the last ~100ms of movement in px/s", () => {
    const s = [
      { t: 0, x: 0, y: 0 },
      { t: 200, x: 10, y: 0 },
      { t: 250, x: 60, y: 5 },
      { t: 300, x: 110, y: 10 },
    ];
    const v = releaseVelocity(s);
    expect(v.vx).toBeCloseTo(1000);
    expect(v.vy).toBeCloseTo(100);
  });
  it("gives zero for a single sample", () => {
    expect(releaseVelocity([{ t: 0, x: 1, y: 1 }])).toEqual({ vx: 0, vy: 0 });
  });
});

describe("stepSpin", () => {
  it("does nothing to the angle while dragging (the pointer owns it)", () => {
    const s = { ...initialSpin(), dragging: true, yaw: 1, vYaw: 5 };
    expect(stepSpin(s, 0.016, true).yaw).toBe(1);
  });
  it("carries a fling with decaying speed", () => {
    let s = { ...initialSpin(), idle: 0, ...flingFromRelease(1500, 0) };
    const v0 = s.vYaw;
    s = stepSpin(s, 0.1, false);
    expect(s.yaw).toBeGreaterThan(0);
    expect(Math.abs(s.vYaw)).toBeLessThan(Math.abs(v0));
    for (let i = 0; i < 300; i++) s = stepSpin(s, 1 / 60, false);
    expect(Math.abs(s.vYaw)).toBeLessThan(0.02);
  });
  it("caps fling speed", () => {
    expect(flingFromRelease(1e7, 0).vYaw).toBe(SPIN.maxSpeed);
  });
  it("springs an over-tilted plate back inside the limit", () => {
    let s = { ...initialSpin(), idle: 0, pitch: 0.55 };
    for (let i = 0; i < 60; i++) s = stepSpin(s, 1 / 60, false);
    expect(s.pitch).toBeLessThanOrEqual(SPIN.pitchLimit + 1e-3);
  });
  it("eases into auto-rotate only after the idle delay", () => {
    let s = { ...initialSpin(), idle: 0 };
    for (let i = 0; i < 60; i++) s = stepSpin(s, 1 / 60, true); // 1s idle
    expect(s.vYaw).toBe(0);
    for (let i = 0; i < 600; i++) s = stepSpin(s, 1 / 60, true); // +10s
    expect(s.vYaw).toBeGreaterThan(SPIN.autoSpeed * 0.9);
  });
  it("clamps zoom", () => {
    expect(clampZoom(10)).toBe(SPIN.zoomMax);
    expect(clampZoom(0)).toBe(SPIN.zoomMin);
  });
});

describe("evolvePose", () => {
  it("grows the relief first, unlit and unturned", () => {
    const mid = evolvePose(EVOLVE.growEnd / 2);
    expect(mid.grow).toBeGreaterThan(0.3);
    expect(mid.grow).toBeLessThan(0.7);
    expect(mid.turn).toBe(0);
    expect(mid.lit).toBe(0);
  });
  it("then turns once and lights while facing away", () => {
    let t = 0;
    while (evolvePose(t).lit < 0.5) t += 0.005;
    const deg = (evolvePose(t).turn * 180) / Math.PI;
    expect(deg).toBeGreaterThan(140);
    expect(deg).toBeLessThan(220);
    const end = evolvePose(EVOLVE.turnEnd);
    expect(end.turn).toBeCloseTo(2 * Math.PI, 6);
    expect(end.grow).toBe(1);
    expect(end.lit).toBeCloseTo(1, 6);
    expect(end.done).toBe(true);
  });
  it("surges past full brightness during the turn", () => {
    const peak = Math.max(...Array.from({ length: 500 }, (_, i) => evolvePose(i * 0.01).lit));
    expect(peak).toBeGreaterThan(1.15);
  });
  it("reduced motion: no sweep, no turn, a short fade", () => {
    const p = evolvePose(0.1, true);
    expect(p.grow).toBe(1);
    expect(p.turn).toBe(0);
    expect(evolvePose(1, true).done).toBe(true);
  });
});

describe("full-colour exposure parity with the production preview", () => {
  it("the shader shows the production colour at the production exposure", () => {
    // fullGlow = printed * uFullGain, then * uBacklight: the product must be ~1
    // so the browser shows lib's preview bytes at their own exposure.
    const m = createPlateMaterial();
    expect(m.uniforms.uFullGain.value * m.uniforms.uBacklight.value).toBeCloseTo(1, 2);
    m.dispose();
  });
});
