import { describe, expect, it } from "vitest";
import { BEATS, FRAME, TURN, beatAt, poseAt } from "./timeline";

const deg = (rad: number) => (rad * 180) / Math.PI;

describe("hero timeline", () => {
  it("turns one full revolution, monotonically, until the landing settle", () => {
    let prev = -Infinity;
    for (let p = 0; p <= 0.735; p += 0.0025) {
      const { yaw } = poseAt(p);
      expect(yaw).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = yaw;
    }
    expect(poseAt(1).yaw).toBeCloseTo(2 * Math.PI, 6);
  });

  it("switches the light on while the plate faces away", () => {
    let p = 0;
    while (poseAt(p).lit < 0.5) p += 0.001;
    const d = deg(poseAt(p).yaw);
    expect(d).toBeGreaterThan(150);
    expect(d).toBeLessThan(215);
  });

  it("overshoots the light briefly, then rests at 1", () => {
    const samples = Array.from({ length: 300 }, (_, i) => poseAt(0.3 + i * 0.001).lit);
    expect(Math.max(...samples)).toBeGreaterThan(1.2);
    expect(poseAt(0.6).lit).toBeCloseTo(1, 6);
  });

  it("brings the frame in during the last part of the turn, with no pause", () => {
    // The frame starts moving before the turn has finished...
    expect(FRAME.start).toBeLessThan(TURN.end);
    const turnSpan = TURN.end - TURN.start;
    expect(TURN.end - FRAME.start).toBeGreaterThanOrEqual(0.15 * turnSpan - 1e-9);
    expect(poseAt(FRAME.start - 0.01).frame).toBe(0);
    expect(poseAt(TURN.end).frame).toBeGreaterThan(0.3);
  });

  it("ends framed, front-facing, on the last text beat with a short hold", () => {
    const end = poseAt(1);
    expect(end.frame).toBe(1);
    expect(deg(end.yaw) % 360).toBeCloseTo(0, 6);
    expect(BEATS).toHaveLength(3);
    expect(beatAt(1)).toBe(2);
    // The framed hold is short but present (button readable before hand-off).
    expect(1 - FRAME.end).toBeGreaterThan(0.1);
    expect(1 - FRAME.end).toBeLessThan(0.25);
  });
});
