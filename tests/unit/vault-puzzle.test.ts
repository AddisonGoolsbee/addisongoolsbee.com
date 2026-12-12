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
  viewBasis,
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

const solve3 = (m: number[][], v: number[]) => {
  const a = m.map((r, i) => [...r, v[i]]);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      if (j === i) continue;
      const f = a[j][i] / a[i][i];
      for (let k = i; k < 4; k++) a[j][k] -= f * a[i][k];
    }
  }
  return a.map((r, i) => r[3] / r[i]);
};

const bestFitError = (eye: V3) => {
  const { samples } = buildMural();
  const c = samples.reduce<V3>((s, x) => [s[0] + x.point[0] / samples.length, s[1] + x.point[1] / samples.length, s[2] + x.point[2] / samples.length], [0, 0, 0]);
  const { forward, right, up } = viewBasis(eye, c);
  const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const seen = samples.map((x) => {
    const d: V3 = [x.point[0] - eye[0], x.point[1] - eye[1], x.point[2] - eye[2]];
    return [dot(d, right) / dot(d, forward), dot(d, up) / dot(d, forward), 1];
  });
  const m = [0, 1, 2].map((i) => [0, 1, 2].map((j) => seen.reduce((s, r) => s + r[i] * r[j], 0)));
  const fit = [0, 1].map((k) => solve3(m, [0, 1, 2].map((i) => seen.reduce((s, r, n) => s + r[i] * samples[n].glyph[k], 0))));
  const off = seen.map((r, n) => Math.hypot(...[0, 1].map((k) => fit[k][0] * r[0] + fit[k][1] * r[1] + fit[k][2] - samples[n].glyph[k])));
  return off.reduce((a, b) => a + b, 0) / off.length;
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

  it("stays noise from the landing, the back wall, the middle and the east side, even allowing any skew", () => {
    expect(bestFitError(muralEye)).toBeLessThan(0.05);
    for (const eye of [[0, 1.6, 0.4], [0, 1.6, 5.8], [0.5, 1.6, 1.5], [5.5, 1.6, 0.5]] as V3[]) expect(bestFitError(eye)).toBeGreaterThan(0.18);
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
