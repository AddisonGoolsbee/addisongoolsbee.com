import { describe, expect, it } from "vitest";
import { generateForest, type Spawn } from "../../src/worlds/arcade/games/forage/forest";
import { baseGrams } from "../../src/worlds/arcade/games/forage/guide";
import {
  deadlyShare,
  INSPECT_TIME_SCALE,
  LANTERN_AT,
  LANTERN_END,
  LANTERN_START,
  lanternLit,
  lightRadius,
  RUN_SECONDS,
  strangerShare,
  sunlight,
  twinSpread,
  twinTiers,
} from "../../src/worlds/arcade/games/forage/ramp";
import { NIGHT_KEEPS, Run } from "../../src/worlds/arcade/games/forage/run";

const samples = Array.from({ length: 101 }, (_, i) => i / 100);
const nonIncreasing = (values: number[]) => values.every((v, i) => i === 0 || v <= values[i - 1] + 1e-9);
const nonDecreasing = (values: number[]) => values.every((v, i) => i === 0 || v >= values[i - 1] - 1e-9);
const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;

describe("forage dusk ramp", () => {
  it("fades the daylight, then lights a lantern whose circle shrinks", () => {
    expect(sunlight(0)).toBe(1);
    expect(sunlight(1)).toBe(0);
    expect(nonIncreasing(samples.map(sunlight))).toBe(true);
    expect(lanternLit(LANTERN_AT - 0.01)).toBe(false);
    expect(lanternLit(LANTERN_AT)).toBe(true);
    expect(lightRadius(LANTERN_AT)).toBeCloseTo(LANTERN_START);
    expect(lightRadius(1)).toBeCloseTo(LANTERN_END);
    expect(nonIncreasing(samples.map(lightRadius))).toBe(true);
  });

  it("keeps the woods in daylight through the first half of the run", () => {
    expect(sunlight(0.25)).toBeGreaterThan(0.85);
    expect(sunlight(0.5)).toBeGreaterThan(0.35);
    expect(lanternLit(0.55)).toBe(false);
  });

  it("makes the deadly mushrooms subtler, commoner and closer as dusk falls", () => {
    expect(nonDecreasing(samples.map((e) => twinTiers(e)[0]))).toBe(true);
    expect(nonDecreasing(samples.map((e) => twinTiers(e)[1]))).toBe(true);
    expect(twinTiers(0)).toEqual([1, 1]);
    expect(twinTiers(0.95)).toEqual([3, 4]);
    expect(nonDecreasing(samples.map(deadlyShare))).toBe(true);
    expect(nonIncreasing(samples.map(strangerShare))).toBe(true);
    expect(nonIncreasing(samples.map(twinSpread))).toBe(true);
  });

  it("shows the ramp in generated woods: late twins hide in subtler details, right beside the real thing", () => {
    const early: Spawn[] = [];
    const late: Spawn[] = [];
    const earlyGap: number[] = [];
    const lateGap: number[] = [];
    for (let seed = 1; seed <= 40; seed++) {
      const forest = generateForest(seed * 101);
      for (const s of forest.spawns) {
        if (!s.species?.deadly) continue;
        const siblings = forest.spawns.filter((o) => o.species?.id === s.species!.parent && Math.abs(o.emerge - s.emerge) < 0.02);
        const gap = Math.min(...siblings.map((o) => Math.hypot(o.x - s.x, o.z - s.z)));
        if (s.emerge > 0 && s.emerge < 0.3) {
          early.push(s);
          if (Number.isFinite(gap)) earlyGap.push(gap);
        }
        if (s.emerge > 0.7) {
          late.push(s);
          if (Number.isFinite(gap)) lateGap.push(gap);
        }
      }
    }
    expect(mean(late.map((s) => s.species!.tier))).toBeGreaterThan(mean(early.map((s) => s.species!.tier)) + 1);
    expect(mean(lateGap)).toBeLessThan(mean(earlyGap) / 2);
  });
});

describe("forage run", () => {
  const firstSafe = (run: Run) => run.forest.spawns.find((s) => s.emerge === 0 && !s.deadly)!;
  const firstDeadly = (run: Run) => run.forest.spawns.find((s) => s.emerge === 0 && s.deadly)!;

  it("spends daylight in real seconds, slower while inspecting, and ends at night", () => {
    const run = new Run(5);
    run.advance(RUN_SECONDS / 10, false);
    expect(run.t).toBeCloseTo(0.1);
    run.advance(RUN_SECONDS / 10, true);
    expect(run.t).toBeCloseTo(0.1 + 0.1 * INSPECT_TIME_SCALE);
    run.advance(RUN_SECONDS, false);
    expect(run.t).toBe(1);
    expect(run.end).toEqual({ reason: "night", spawn: null });
  });

  it("weighs only safe mushrooms into the basket", () => {
    const run = new Run(9);
    const safe = run.forest.spawns.filter((s) => s.emerge === 0 && !s.deadly).slice(0, 3);
    for (const s of safe) expect(run.pick(s)).toBeNull();
    expect(run.basket).toEqual(safe);
    expect(run.grams).toBe(safe.reduce((sum, s) => sum + s.grams, 0));
    for (const s of safe) expect(s.grams).toBe(Math.round(baseGrams(s.traits) * s.size * s.size));
    expect(run.pick(safe[0])).toBeNull();
    expect(run.basket).toHaveLength(3);
  });

  it("ends the run on one deadly pick and banks nothing", () => {
    const run = new Run(11);
    const safe = firstSafe(run);
    run.pick(safe);
    expect(run.banked).toBe(0);
    const bad = firstDeadly(run);
    expect(run.pick(bad)).toEqual({ reason: "deadly", spawn: bad });
    expect(run.grams).toBe(safe.grams);
    expect(run.banked).toBe(0);
    const another = run.forest.spawns.find((s) => s.emerge === 0 && !s.deadly && s !== safe)!;
    expect(run.pick(another)).toBeNull();
    expect(run.banked).toBe(0);
  });

  it("spills half the basket when night falls before heading home", () => {
    const run = new Run(19);
    const safe = run.forest.spawns.filter((s) => s.emerge === 0 && !s.deadly).slice(0, 3);
    for (const s of safe) run.pick(s);
    run.advance(RUN_SECONDS, false);
    expect(run.end?.reason).toBe("night");
    expect(NIGHT_KEEPS).toBeLessThan(1);
    expect(run.banked).toBe(Math.floor(run.grams * NIGHT_KEEPS));
    expect(run.banked).toBeLessThan(run.grams);
  });

  it("only offers mushrooms that have come up", () => {
    const run = new Run(13);
    const later = run.forest.spawns.find((s) => s.emerge > 0.5)!;
    expect(run.available(later)).toBe(false);
    expect(run.pick(later)).toBeNull();
    run.advance(RUN_SECONDS * later.emerge + 0.01, false);
    expect(run.available(later)).toBe(true);
  });

  it("lets the forager head home with the basket", () => {
    const run = new Run(17);
    run.pick(firstSafe(run));
    expect(run.banked).toBe(0);
    run.goHome();
    expect(run.end).toEqual({ reason: "home", spawn: null });
    expect(run.banked).toBe(run.grams);
    expect(run.banked).toBeGreaterThan(0);
    run.advance(RUN_SECONDS, false);
    expect(run.end?.reason).toBe("home");
  });

  it("weighs stout, broad mushrooms heavier than slender cones", () => {
    const stout = baseGrams({ shape: "flat", color: "rust", spots: "smooth", underside: "gills", ring: "bare", stem: "stout", bruise: "none", substrate: "moss" });
    const slender = baseGrams({ shape: "cone", color: "rust", spots: "smooth", underside: "gills", ring: "bare", stem: "slender", bruise: "none", substrate: "moss" });
    expect(stout).toBeGreaterThan(slender);
  });
});
