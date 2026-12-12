import { describe, expect, it } from "vitest";
import { boost, distance, mul, origin, rotation } from "../../src/engine/hyper/lorentz";
import { Tiling } from "../../src/engine/hyper/tiling";
import { ROW, makePlan, pair } from "../../src/worlds/hyperbolic/plan";

describe("the hyperbolic place plan", () => {
  const t = new Tiling();
  const plan = makePlan(t);
  const cell = (k: string) => t.cells.get(k)!;

  it("builds the first room from five squares round one corner, open between them", () => {
    expect(new Set(plan.pentagon).size).toBe(5);
    expect(plan.pentagon[0]).toBe(t.root.key);
    for (let i = 0; i < 5; i++) {
      const a = cell(plan.pentagon[i]);
      const b = cell(plan.pentagon[(i + 1) % 5]);
      expect(a.next.includes(b)).toBe(true);
      expect(plan.edges.get(pair(a.key, b.key))).toBe("open");
    }
  });

  it("puts the spire room behind the door, with one way in", () => {
    const p = cell(plan.behind);
    const kinds = [0, 1, 2, 3].map((e) => plan.edges.get(pair(p.key, t.neighbor(p, e).key)) ?? (t.neighbor(p, e) === t.root ? "portal" : "?"));
    expect(kinds.filter((k) => k === "door")).toHaveLength(1);
    expect(kinds.filter((k) => k === "solid")).toHaveLength(2);
    expect(kinds).toContain("portal");
    expect(plan.pentagon).not.toContain(plan.behind);
  });

  it("starts the two rows of lamps parallel and lets them drift apart while both stay straight", () => {
    const start = mul(rotation(Math.PI * 1.5), boost(ROW.start, 0));
    const side = mul(start, boost(0, -ROW.offset));
    const gap = (s: number) => distance(origin(mul(start, boost(s, 0))), origin(mul(side, boost(s, 0))));
    expect(gap(0)).toBeCloseTo(ROW.offset, 12);
    for (const s of [0.5, 1, 2, 3]) expect(Math.cosh(gap(s))).toBeCloseTo(Math.cosh(s) ** 2 * Math.cosh(ROW.offset) - Math.sinh(s) ** 2, 9);
    expect(gap(ROW.side - ROW.start)).toBeGreaterThan(10 * ROW.offset);
    const lamps = [...plan.decor.values()].flat().filter((d) => d.name === "lamp");
    expect(lamps.length).toBeGreaterThan(25);
  });

  it("hides three things and keeps them where the plan says", () => {
    expect(plan.pickups.map((p) => p.id).sort()).toEqual(["hyper-parallels", "hyper-point", "hyper-sock"]);
    expect(plan.pickups.find((p) => p.id === "hyper-sock")!.cell).toBe(plan.plinth);
    expect(plan.pickups.find((p) => p.id === "hyper-point")!.cell).toBe(plan.behind);
  });
});
