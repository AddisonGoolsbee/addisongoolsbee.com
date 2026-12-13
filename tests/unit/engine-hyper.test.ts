import { describe, expect, it } from "vitest";
import { apply, boost, distance, expPoint, identity, invert, kleinPoint, lineNormal, logPoint, minkowski, mul, origin, renormalize, rotation, split, type M3 } from "../../src/engine/hyper/lorentz";
import { AT_VERTEX, EXACT, HALF, KLEIN, TILE, Tiling, relative, turn } from "../../src/engine/hyper/tiling";
import { PHI, zfloat, zmmul, type ZM } from "../../src/engine/hyper/zphi";

const near = (a: M3, b: M3, eps = 1e-9) => a.every((v, i) => Math.abs(v - b[i]) < eps);
const power = (m: M3, n: number) => {
  let r = identity();
  for (let i = 0; i < n; i++) r = mul(r, m);
  return r;
};
const zpower = (m: ZM, n: number) => {
  let r: ZM = EXACT.quarter.map((_, i) => (i % 4 === 0 ? ([1n, 0n] as const) : ([0n, 0n] as const)));
  for (let i = 0; i < n; i++) r = zmmul(r, m);
  return r;
};
const isOne = (m: ZM) => m.every((c, i) => c[1] === 0n && c[0] === (i % 4 === 0 ? 1n : 0n));

describe("lorentz", () => {
  it("keeps the hyperboloid and the metric", () => {
    const m = mul(mul(boost(0.7, -1.3), rotation(0.4)), boost(-2.1, 0.5));
    const p = apply(m, [0, 0, 1]);
    expect(minkowski(p, p)).toBeCloseTo(-1, 9);
    expect(near(mul(m, invert(m)), identity())).toBe(true);
  });

  it("exp and log are inverse and keep distance from the origin", () => {
    const p = expPoint(1.2, -0.7);
    expect(distance(p, [0, 0, 1])).toBeCloseTo(Math.hypot(1.2, 0.7), 10);
    const [x, y] = logPoint(p);
    expect(x).toBeCloseTo(1.2, 10);
    expect(y).toBeCloseTo(-0.7, 10);
  });

  it("splits a pose into a translation and a turn", () => {
    const m = mul(boost(0.3, 1.1), rotation(-2.2));
    const s = split(m);
    expect(s.dx).toBeCloseTo(0.3, 9);
    expect(s.dy).toBeCloseTo(1.1, 9);
    expect(s.angle).toBeCloseTo(-2.2, 9);
  });

  it("renormalizes a drifted matrix back onto the group", () => {
    const m = mul(boost(0.5, 0.2), rotation(1));
    m[0] += 1e-4;
    m[5] -= 1e-4;
    renormalize(m);
    expect(near(mul(m, invert(m)), identity(), 1e-12)).toBe(true);
  });

  it("measures distance to a geodesic from its Minkowski normal", () => {
    const n = lineNormal(kleinPoint(0.5, -0.8), kleinPoint(0.5, 0.8));
    expect(Math.asinh(Math.abs(minkowski([0, 0, 1], n)))).toBeCloseTo(Math.atanh(0.5), 10);
  });
});

describe("the five squares at a corner tiling", () => {
  it("has the right shape", () => {
    expect(TILE.area).toBeCloseTo((2 * Math.PI) / 5, 12);
    expect(Math.cosh(2 * TILE.mid)).toBeCloseTo(PHI, 12);
    const v = kleinPoint(KLEIN.vertex / Math.SQRT2, KLEIN.vertex / Math.SQRT2);
    expect(distance(v, [0, 0, 1])).toBeCloseTo(TILE.vertex, 12);
  });

  it("satisfies the group relations a^4 = e^2 = (ae)^5 = 1, in floats and exactly", () => {
    const a = turn(1);
    expect(near(power(a, 4), identity())).toBe(true);
    expect(near(mul(HALF, HALF), identity())).toBe(true);
    expect(near(power(mul(a, HALF), 5), identity(), 1e-9)).toBe(true);
    expect(near(power(mul(a, HALF), 1), identity(), 1e-3)).toBe(false);
    expect(isOne(zpower(EXACT.quarter, 4))).toBe(true);
    expect(isOne(zmmul(EXACT.half, EXACT.half))).toBe(true);
    expect(isOne(zpower(zmmul(EXACT.quarter, EXACT.half), 5))).toBe(true);
    expect(isOne(zpower(zmmul(EXACT.quarter, EXACT.half), 4))).toBe(false);
  });

  it("matches the exact generators in the scaled basis", () => {
    const s = EXACT.scale;
    const scaled = (m: M3) => new Float64Array([m[0], m[1], m[2] * s, m[3], m[4], m[5] * s, m[6] / s, m[7] / s, m[8]]);
    const word = mul(mul(HALF, turn(1)), mul(HALF, turn(3)));
    const exact = zmmul(zmmul(EXACT.half, EXACT.quarter), zmmul(EXACT.half, zpower(EXACT.quarter, 3)));
    expect(near(scaled(word), new Float64Array(exact.map(zfloat)), 1e-9)).toBe(true);
  });

  it("links every neighbour both ways with inverse steps", () => {
    const t = new Tiling();
    for (let e = 0; e < 4; e++) {
      const n = t.neighbor(t.root, e);
      const back = n.next.indexOf(t.root);
      expect(back).toBeGreaterThanOrEqual(0);
      expect(near(mul(relative(e, t.root.spin[e]), relative(back, n.spin[back])), identity(), 1e-9)).toBe(true);
    }
  });

  it("names a tile the same whichever way you walk to it", () => {
    const t = new Tiling();
    const a = t.walk([0, 1]);
    const b = t.walk([1, 0]);
    expect(a.cell).not.toBe(b.cell);
    const c = t.walk([0, 0, 2, 2]);
    expect(c.cell).toBe(t.root);
    const far = t.walk([0, 1, 1, 0, 3, 0, 2, 1, 0]);
    const there = far.m;
    const center = origin(there);
    let hits = 0;
    for (const cell of t.cells.values()) if (cell === far.cell) hits++;
    expect(hits).toBe(1);
    expect(distance(center, [0, 0, 1])).toBeGreaterThan(3);
  });

  it("closes around a vertex after five tiles and never before", () => {
    const t = new Tiling();
    for (let corner = 0; corner < 4; corner++) {
      let cell = t.root;
      let edge = corner;
      const m = identity();
      const seen: string[] = [];
      for (let i = 0; i < 5; i++) {
        const s = t.step(cell, edge);
        mul(m, s.rel, m);
        const back = s.cell.next.indexOf(cell);
        cell = s.cell;
        seen.push(cell.key);
        edge = (back + 3) % 4;
      }
      expect(cell).toBe(t.root);
      expect(new Set(seen).size).toBe(5);
      expect(Math.abs(Math.atan2(m[3], m[0]))).toBeLessThan(1e-9);
    }
  });

  it("walks the streets round one block back to the start, after turning 2π plus its area", () => {
    const leg = 2 * TILE.halfEdge;
    const exterior = Math.PI - (2 * Math.PI) / AT_VERTEX;
    const start = mul(boost(0, -TILE.mid), boost(-TILE.halfEdge, 0));
    let pose: M3 = new Float64Array(start);
    let turned = 0;
    for (let i = 0; i < 4; i++) {
      for (let s = 0; s < 200; s++) pose = mul(pose, boost(leg / 200, 0));
      pose = mul(pose, rotation(exterior));
      turned += exterior;
    }
    const back = mul(invert(start), pose);
    expect(near(back, identity(), 1e-8)).toBe(true);
    expect(turned - 2 * Math.PI).toBeCloseTo(TILE.area, 12);
  });

  it("turns anything carried without turning by the block's area: holonomy", () => {
    const leg = 2 * TILE.halfEdge;
    const exterior = Math.PI - (2 * Math.PI) / AT_VERTEX;
    const start = mul(boost(0, -TILE.mid), boost(-TILE.halfEdge, 0));
    let pose: M3 = new Float64Array(start);
    for (let i = 0; i < 4; i++) pose = mul(pose, boost(leg * Math.cos(i * exterior), leg * Math.sin(i * exterior)));
    const back = mul(invert(start), pose);
    expect(distance(origin(back), [0, 0, 1])).toBeLessThan(1e-9);
    expect(Math.abs(Math.atan2(back[3], back[0]))).toBeCloseTo(TILE.area, 9);
  });

  it("does not close a square of right angles", () => {
    let pose: M3 = identity();
    const leg = 2 * TILE.halfEdge;
    for (let i = 0; i < 4; i++) {
      pose = mul(pose, boost(leg, 0));
      pose = mul(pose, rotation(Math.PI / 2));
    }
    expect(distance(origin(pose), [0, 0, 1])).toBeGreaterThan(0.5);
  });

  it("grows exponentially: tiles within n steps", () => {
    const t = new Tiling();
    const rings: number[] = [1];
    let frontier = [t.root];
    const seen = new Set([t.root.key]);
    for (let r = 1; r <= 6; r++) {
      const next = [];
      for (const c of frontier)
        for (let e = 0; e < 4; e++) {
          const n = t.neighbor(c, e);
          if (seen.has(n.key)) continue;
          seen.add(n.key);
          next.push(n);
        }
      rings.push(next.length);
      frontier = next;
    }
    expect(rings).toEqual([1, 4, 12, 28, 64, 148, 340]);
    for (let r = 4; r <= 6; r++) expect(rings[r] / rings[r - 1]).toBeGreaterThan(2.25);
    expect(rings[6]).toBeGreaterThan(10 * 4 * 6);
  });
});
