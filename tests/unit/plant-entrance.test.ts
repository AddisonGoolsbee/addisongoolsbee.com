import { describe, expect, it } from "vitest";
import { entranceEnd, potPose, SPROUT, stemHeight } from "../../src/features/plant/entrance";
import { heightAt } from "../../src/features/plant/model";

describe("clappy plant entrance", () => {
  it("pops the pot up from below the screen, stretched, and lands it squashed before settling", () => {
    const start = potPose(0, 48);
    expect(start.rise).toBe(-48);
    expect(start.sy).toBeGreaterThan(1.2);
    expect(Math.max(...[0.1, 0.14, 0.18].map((t) => potPose(t, 48).rise))).toBeGreaterThan(5);
    const land = potPose(0.26, 48);
    expect(land.rise).toBe(0);
    expect(land.sy).toBeLessThan(0.8);
    expect(land.sx).toBeGreaterThan(1.1);
    const rest = potPose(0.6, 48);
    expect(Math.abs(rest.sy - 1)).toBeLessThan(0.02);
  });

  it("grows the stem out of the pot to its height with a springy overshoot, in about a second", () => {
    const target = heightAt(10_000);
    expect(stemHeight(SPROUT, target, 900)).toBe(0);
    const path = Array.from({ length: 80 }, (_, i) => stemHeight(SPROUT + i / 100, target, 900));
    expect(Math.max(...path)).toBeGreaterThan(target * 1.03);
    expect(stemHeight(entranceEnd(target, 900), target, 900)).toBeCloseTo(target, 5);
    expect(entranceEnd(target, 900)).toBeLessThanOrEqual(1.1);
  });

  it("caps the grow for a very tall plant: it crosses the screen at a steady clip and still ends on time", () => {
    const target = heightAt(10_000_000);
    const end = entranceEnd(target, 900);
    expect(end).toBeLessThanOrEqual(1.1);
    expect(end).toBe(entranceEnd(heightAt(100_000), 900));
    expect(stemHeight(end, target, 900)).toBeCloseTo(target, 5);
    const across = Array.from({ length: 40 }, (_, i) => stemHeight(SPROUT + i / 100, target, 900)).findIndex((h) => h >= 900) / 100;
    expect(across).toBeGreaterThan(0.25);
    expect(across).toBeLessThan(0.45);
  });
});
