import { describe, expect, it } from "vitest";
import { ANTE, CRATES, type V3 } from "../../src/worlds/vault/layout";
import { POSITIONS } from "../../src/worlds/vault/lock";
import {
  buildMural,
  castRay,
  clues,
  combination,
  combinationOf,
  footprints,
  glyphRays,
  lampPosition,
  lamps,
  muralAim,
  muralEye,
  muralNumber,
  muralSurfaces,
  mushrooms,
  viewedFrom,
} from "../../src/worlds/vault/puzzle";

const distanceToStrokes = (p: [number, number], strokes: [number, number][][]) => {
  let best = Infinity;
  for (const s of strokes)
    for (let i = 0; i < s.length - 1; i++) {
      const [ax, ay] = s[i];
      const [bx, by] = s[i + 1];
      const l2 = (bx - ax) ** 2 + (by - ay) ** 2;
      const t = l2 ? Math.max(0, Math.min(1, ((p[0] - ax) * (bx - ax) + (p[1] - ay) * (by - ay)) / l2)) : 0;
      best = Math.min(best, Math.hypot(p[0] - ax - t * (bx - ax), p[1] - ay - t * (by - ay)));
    }
  return best;
};

describe("vault puzzle", () => {
  it("derives the combination from the clues in the room", () => {
    expect(combination).toEqual([
      mushrooms.reduce((n, c) => n + c.count, 0),
      lamps.length,
      Number(muralNumber),
    ]);
    expect(combination).toEqual([11, 6, 23]);
    expect(combinationOf({ mushrooms: [{ x: 0, z: 0, count: 3 }], lamps: lamps.slice(0, 2), mural: "17" })).toEqual([3, 2, 17]);
  });

  it("has one clue per tumbler, every number on the dial and no repeats", () => {
    expect(clues).toHaveLength(combination.length);
    for (const n of combination) {
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(POSITIONS);
    }
    expect(new Set(combination).size).toBe(combination.length);
  });

  it("puts every mushroom and lamp inside the antechamber", () => {
    for (const m of mushrooms) expect(Math.hypot(m.x, m.z)).toBeLessThan(ANTE.walk);
    for (const l of lamps) {
      const [x, y, z] = lampPosition(l);
      expect(Math.hypot(x, z)).toBeLessThan(ANTE.r);
      expect(y).toBeGreaterThan(1.8);
      expect(y).toBeLessThan(ANTE.wallTop);
    }
    expect(Math.hypot(footprints.x, footprints.z)).toBeLessThan(ANTE.walk);
  });

  it("finds the nearest surface along a ray", () => {
    expect(castRay([0, 1, 0], [0, -1, 0])?.t).toBeCloseTo(1);
    const crate = CRATES[2];
    const cx = (crate.min[0] + crate.max[0]) / 2;
    const cz = (crate.min[2] + crate.max[2]) / 2;
    const hit = castRay([cx, 5, cz], [0, -1, 0]);
    expect(hit?.t).toBeCloseTo(5 - crate.max[1]);
    expect(hit?.normal).toEqual([0, 1, 0]);
  });

  it("paints the number across several surfaces", () => {
    const mural = buildMural();
    expect(mural.positions.length).toBeGreaterThan(600);
    expect(mural.surfaces.size).toBeGreaterThanOrEqual(3);
    const kinds = new Set([...mural.surfaces].map((i) => muralSurfaces[i].kind));
    expect(kinds.has("floor")).toBe(true);
    expect(kinds.has("box")).toBe(true);
  });

  it("reads as the number only from the footprints", () => {
    const mural = buildMural();
    const { strokes } = glyphRays(muralNumber, muralEye, muralAim);
    const error = (eye: V3) => {
      const errors = mural.samples.map((s) => distanceToStrokes(viewedFrom(eye, muralAim, s.point), strokes));
      return errors.reduce((a, b) => a + b, 0) / errors.length;
    };
    expect(error(muralEye)).toBeLessThan(0.005);
    expect(error([muralEye[0] - 1.2, muralEye[1], muralEye[2] + 0.4])).toBeGreaterThan(0.06);
    expect(error([muralEye[0] + 0.8, muralEye[1], muralEye[2] - 1.2])).toBeGreaterThan(0.06);
  });

  it("covers every digit of the number from the footprints", () => {
    const mural = buildMural();
    const u = mural.samples.map((s) => viewedFrom(muralEye, muralAim, s.point)[0]);
    for (let i = 0; i < muralNumber.length; i++) {
      const x0 = i * 0.74;
      expect(u.filter((x) => x >= x0 && x <= x0 + 0.62).length).toBeGreaterThan(25);
    }
  });
});
