import { describe, expect, it } from "vitest";
import { CUBE, CubeTiling } from "../../src/engine/hyper/cube";
import { apply, identity, mul, origin, rotation, type M3 } from "../../src/engine/hyper/lorentz";
import { boost, distance, dot, expPoint, images, invert, kleinPoint, logPoint, renormalize, split } from "../../src/engine/hyper/sphere";
import { makeSpherePlan, rampHeight, DOOR_FRAME } from "../../src/worlds/hyperbolic/sphere/plan";
import { HALL, RAMP, RS } from "../../src/worlds/hyperbolic/sphere/layout";

const near = (a: M3, b: M3, eps = 1e-9) => a.every((v, i) => Math.abs(v - b[i]) < eps);
const angleOf = (a: [number, number], b: [number, number]) => Math.acos((a[0] * b[0] + a[1] * b[1]) / (Math.hypot(...a) * Math.hypot(...b)));

describe("sphere", () => {
  it("keeps the sphere and the dot product", () => {
    const m = mul(mul(boost(0.7, -1.3), rotation(0.4)), boost(-2.1, 0.5));
    const p = apply(m, [0, 0, 1]);
    expect(dot(p, p)).toBeCloseTo(1, 12);
    expect(near(mul(m, invert(m)), identity())).toBe(true);
    const drift = new Float64Array(m.map((v, i) => v + (i % 3 === 0 ? 1e-6 : 0)));
    const fixed = renormalize(drift);
    expect(near(mul(fixed, invert(fixed)), identity(), 1e-12)).toBe(true);
  });

  it("exp, log and split are inverse, and walking 2π comes back", () => {
    const p = expPoint(1.2, -0.7);
    expect(distance(p, [0, 0, 1])).toBeCloseTo(Math.hypot(1.2, 0.7), 10);
    const [x, y] = logPoint(p);
    expect(x).toBeCloseTo(1.2, 10);
    expect(y).toBeCloseTo(-0.7, 10);
    const s = split(mul(boost(0.3, 1.1), rotation(-2.2)));
    expect([s.dx, s.dy, s.angle].map((v) => +v.toFixed(9))).toEqual([0.3, 1.1, -2.2]);
    expect(near(boost(2 * Math.PI, 0), identity())).toBe(true);
  });

  it("gnomonic straight lines are great circles", () => {
    const a = kleinPoint(-0.8, 0.3);
    const b = kleinPoint(0.9, 0.3);
    const m = kleinPoint(0.05, 0.3);
    const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    expect(dot(n, m)).toBeCloseTo(0, 12);
  });

  it("something just behind you shows up straight ahead, the long way round", () => {
    const behind = expPoint(0, -0.02);
    const [x, y] = images(behind, [0, 0, 1], 1);
    expect(x).toBeCloseTo(0, 9);
    expect(y).toBeCloseTo(2 * Math.PI - 0.02, 9);
  });

  it("past a quarter of the way round, the same thing looks bigger the further away it is", () => {
    const width = (d: number) => {
      const half = 0.1;
      const l = mul(boost(0, d), boost(half, 0));
      const r = mul(boost(0, d), boost(-half, 0));
      return angleOf(logPoint(origin(l)), logPoint(origin(r)));
    };
    expect(width(0.3 * Math.PI)).toBeGreaterThan(width(0.5 * Math.PI));
    expect(width(0.8 * Math.PI)).toBeGreaterThan(width(0.6 * Math.PI));
    expect(width(0.95 * Math.PI)).toBeGreaterThan(width(0.3 * Math.PI));
  });

  it("a thing across the far pole is drawn in one piece on each side, not torn", () => {
    const center = expPoint(0, Math.PI - 0.05);
    const a = apply(boost(0, Math.PI - 0.05), expPoint(0, 0.1));
    const naive = Math.hypot(...logPoint(center).map((v, i) => v - logPoint(a)[i]));
    const kept = Math.hypot(...images(center, center, 0).map((v, i) => v - images(a, center, 0)[i]));
    expect(naive).toBeGreaterThan(5);
    expect(kept).toBeLessThan(0.2);
    const other = Math.hypot(...images(center, center, 1).map((v, i) => v - images(a, center, 1)[i]));
    expect(other).toBeLessThan(0.2);
  });
});

describe("cube tiling", () => {
  const t = new CubeTiling();
  const across = (cell: (typeof t)["root"], from: (typeof t)["root"]) => (cell.next.indexOf(from) + 2) % 4;

  it("has six squares, three at every corner", () => {
    expect(t.cells.size).toBe(6);
    for (const c of t.cells.values()) expect(new Set(c.next).size).toBe(4);
    const count = new Map<string, number>();
    for (const c of t.cells.values())
      for (let e = 0; e < 4; e++) {
        const k = apply(mul(t.frames.get(c)!, rotation((e * Math.PI) / 2)), kleinPoint(1, 1)).map((v) => Math.round(v * 1e6)).join(",");
        count.set(k, (count.get(k) ?? 0) + 1);
      }
    expect(count.size).toBe(8);
    expect([...count.values()].every((n) => n === 3)).toBe(true);
  });

  it("four rooms dead straight brings you back into the room you left, facing the same way", () => {
    let prev = t.root;
    let s = t.step(t.root, 0);
    let m: M3 = new Float64Array(s.rel);
    let cell = s.cell;
    for (let i = 0; i < 3; i++) {
      const e = across(cell, prev);
      s = t.step(cell, e);
      m = mul(m, s.rel);
      prev = cell;
      cell = s.cell;
    }
    expect(cell).toBe(t.root);
    expect(near(m, identity(), 1e-9)).toBe(true);
  });

  it("round one corner is three rooms, and three straight legs with three left turns close up where flat ground needs four", () => {
    const a = t.step(t.root, 0);
    const b = t.step(a.cell, (a.cell.next.indexOf(t.root) + 3) % 4);
    expect(b.cell.next).toContain(t.root);
    expect(b.cell).toBe(t.root.next[1]);
    const leg = mul(boost(2 * CUBE.mid, 0), rotation(Math.PI / 2));
    const three = mul(mul(leg, leg), leg);
    expect(near(three, identity(), 1e-9)).toBe(true);
    const first = mul(boost(2 * CUBE.mid, 0), rotation(Math.PI / 2));
    expect(t.locate(new Float64Array(first), t.root)).toBe(a.cell);
    expect(t.locate(mul(first, leg), t.root)).toBe(b.cell);
  });

  it("re-tiles a pose that walked over an edge", () => {
    const pose = boost(CUBE.mid + 0.1, 0);
    const cell = t.locate(pose, t.root);
    expect(cell).toBe(t.root.next[0]);
    expect(distance(origin(pose), [0, 0, 1])).toBeLessThan(CUBE.mid);
  });
});

describe("sphere plan", () => {
  const t = new CubeTiling();
  const plan = makeSpherePlan(t);

  it("the ramp climbs the whole way round the equator and its top is the deck over its foot", () => {
    let last = -1;
    for (let i = 0; i <= 200; i++) {
      const psi = (i / 200) * (2 * Math.PI - RAMP.platform / RS);
      const h = rampHeight(psi);
      expect(h).toBeGreaterThanOrEqual(last);
      last = h;
    }
    expect(rampHeight(0)).toBe(0);
    expect(rampHeight(-0.01)).toBe(RAMP.top);
    expect(last).toBeCloseTo(RAMP.top, 9);
    expect(RAMP.top - RAMP.thick).toBeGreaterThan(2.5);
    for (const c of plan.belt) expect(plan.walls.get(c)!.some((w) => w.y1 > 0.5 && w.thick === RAMP.half * 2)).toBe(true);
    expect(plan.walls.get(plan.deck.cell)!.some((w) => w.y1 === RAMP.top && w.thick === RAMP.deck * 2)).toBe(true);
  });

  it("the belt is a ring of four, the corner three meet at one post, and the far room is opposite the door", () => {
    plan.belt.forEach((c, i) => expect(c.next).toContain(plan.belt[(i + 1) % 4]));
    const [a, b, c] = plan.corner;
    expect(a.next).toContain(b);
    expect(b.next).toContain(c);
    expect(c.next).toContain(a);
    const far = apply(t.frames.get(plan.far)!, [0, 0, 1]);
    expect(dot(far, [0, 0, 1])).toBeCloseTo(-1, 9);
    const door = origin(DOOR_FRAME);
    expect(distance(door, [0, 0, 1]) * RS).toBeCloseTo(HALL.pole, 9);
  });
});
