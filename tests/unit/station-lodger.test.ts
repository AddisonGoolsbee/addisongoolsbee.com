import { describe, expect, it } from "vitest";
import { createLodger, feed, moodFor, stepLodger, type LodgerSense } from "../../src/worlds/station/lodger";

const bounds = { min: [9.4, -1, -28] as [number, number, number], max: [23, 8, -12] as [number, number, number] };
const calm: LodgerSense = { player: [11, 0, -20], playerSpeed: 0, dark: false, food: false };

describe("the lodger", () => {
  it("ignores a ration in the light or from a moving player", () => {
    const s = createLodger([18, 3, -20]);
    expect(moodFor(s, { ...calm, food: true })).not.toBe("hungry");
    expect(moodFor(s, { ...calm, food: true, dark: true, playerSpeed: 1 })).not.toBe("hungry");
  });

  it("comes close for a ration held out by a still player in the dark", () => {
    const s = createLodger([18, 3, -20]);
    for (let i = 0; i < 600; i++) stepLodger(s, { ...calm, food: true, dark: true }, bounds, 1 / 60);
    expect(s.mood).toBe("hungry");
    expect(Math.hypot(s.pos[0] - 11, s.pos[1] - 1.4, s.pos[2] + 20)).toBeLessThan(3);
  });

  it("darts away from a fast player and drifts closer in the dark", () => {
    const s = createLodger([12, 1.4, -20]);
    expect(moodFor(s, { ...calm, playerSpeed: 3 })).toBe("shy");
    expect(moodFor(s, { ...calm, dark: true })).toBe("curious");
  });

  it("eats, then stays content", () => {
    const s = createLodger([12, 1.4, -20]);
    feed(s);
    stepLodger(s, calm, bounds, 0.5);
    expect(s.mood).toBe("eating");
    for (let i = 0; i < 200; i++) stepLodger(s, calm, bounds, 1 / 60);
    expect(s.mood).toBe("content");
  });

  it("never leaves the bay", () => {
    const s = createLodger([22, 7, -13]);
    for (let i = 0; i < 3000; i++) stepLodger(s, { ...calm, player: [30, 10, -5], playerSpeed: 4 }, bounds, 1 / 60);
    for (let k = 0; k < 3; k++) {
      expect(s.pos[k]).toBeGreaterThanOrEqual(bounds.min[k]);
      expect(s.pos[k]).toBeLessThanOrEqual(bounds.max[k]);
    }
  });
});
