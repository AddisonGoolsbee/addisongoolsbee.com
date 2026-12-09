import { describe, expect, it } from "vitest";
import { dot, polygonArea, rotate } from "../../src/worlds/arcade/games/jugs/geometry";
import {
  INNER_AREA,
  sloshFrequency,
  sloshTarget,
  stepSlosh,
  water,
  worldDown,
} from "../../src/worlds/arcade/games/jugs/slosh";

describe("jug water", () => {
  it("keeps the same volume however the jug is turned", () => {
    for (const fill of [0.1, 0.5, 0.9]) {
      for (const angle of [0, 0.4, 1.2, Math.PI / 2, 2.6, Math.PI, 4.4]) {
        const w = water(fill, rotate({ x: 0, y: 1 }, angle));
        expect(polygonArea(w.poly) / INNER_AREA).toBeCloseTo(fill, 2);
      }
    }
  });

  it("lies flat across the jug, below the surface line", () => {
    const down = worldDown(0.35);
    const w = water(0.5, down);
    for (const p of w.poly) expect(dot(p, down)).toBeGreaterThanOrEqual(w.level - 1e-6);
  });

  it("pools on the low side when the surface tilts", () => {
    expect(Math.abs(water(0.5, worldDown(0)).centroid.x)).toBeLessThan(0.01);
    expect(water(0.5, worldDown(0.3)).centroid.x).toBeGreaterThan(1);
    expect(water(0.5, worldDown(-0.3)).centroid.x).toBeLessThan(-1);
  });

  it("is empty for an empty jug and whole for a brim full one", () => {
    expect(water(0, worldDown(0)).poly).toEqual([]);
    expect(polygonArea(water(1, worldDown(0)).poly)).toBeCloseTo(INNER_AREA, 6);
  });
});

describe("slosh model", () => {
  it("tilts the surface against sideways acceleration", () => {
    expect(sloshTarget(0, 0)).toBeCloseTo(0, 9);
    expect(sloshTarget(9.81, 0)).toBeCloseTo(-Math.PI / 4, 6);
    expect(sloshTarget(-4, 0)).toBeGreaterThan(0);
  });

  it("overshoots, then settles on the target", () => {
    const s = { tilt: 0, rate: 0 };
    let peak = 0;
    for (let i = 0; i < 900; i++) {
      stepSlosh(s, 0.3, 1 / 60, 0.5);
      peak = Math.max(peak, s.tilt);
    }
    expect(peak).toBeGreaterThan(0.4);
    expect(s.tilt).toBeCloseTo(0.3, 2);
  });

  it("sloshes faster in deeper water, around 1.7 Hz half full", () => {
    expect(sloshFrequency(0.1)).toBeLessThan(sloshFrequency(0.5));
    expect(sloshFrequency(0.5) / (2 * Math.PI)).toBeGreaterThan(1.4);
    expect(sloshFrequency(0.5) / (2 * Math.PI)).toBeLessThan(2);
  });

  it("never tips the surface past its limit", () => {
    const s = { tilt: 0, rate: 0 };
    for (let i = 0; i < 120; i++) stepSlosh(s, 5, 1 / 60, 0.9);
    expect(Math.abs(s.tilt)).toBeLessThanOrEqual(1.1);
  });
});
