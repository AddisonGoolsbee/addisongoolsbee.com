import { describe, expect, it } from "vitest";
import { FLOWER_AT, heightAt, KINDS, leaf, leafAt, leafY, leavesAt, maturity, PLANT_AT, SPECIALS, stemAt } from "../../src/features/plant/model";
import { eventTris, potMesh, SECTION, sectionTris, SEEDS, tipStart, tipTris, toMesh } from "../../src/features/plant/mesh";
import { center, pick, toScreen } from "../../src/features/plant/pick";

describe("clappy plant growth", () => {
  it("is a fixed height per count: a sprout at 25, a laptop screen at ten thousand, twenty at ten million", () => {
    expect(heightAt(PLANT_AT - 1)).toBe(0);
    expect(heightAt(25)).toBeCloseTo(67, 0);
    expect(heightAt(1600)).toBeCloseTo(405, -1);
    expect(heightAt(10_000)).toBeCloseTo(900, 5);
    expect(heightAt(10_000_000)).toBeGreaterThan(17_500);
    expect(heightAt(10_000_000)).toBeLessThan(18_500);
    for (let n = 25; n < 10_000_000; n = Math.ceil(n * 1.37)) expect(heightAt(n + 1)).toBeGreaterThan(heightAt(n));
  });

  it("unfurls the first leaf soon after it appears and keeps unfurling leaves all the way to ten million", () => {
    expect(leavesAt(25)).toBe(0);
    expect(leafAt(1)).toBeGreaterThan(25);
    expect(leafAt(1)).toBeLessThan(40);
    let last = PLANT_AT;
    for (let k = 1; leafAt(k) <= 10_000_000; k++) {
      expect(leafAt(k)).toBeGreaterThan(last);
      expect(leavesAt(leafAt(k))).toBe(k);
      expect(leavesAt(leafAt(k) - 1)).toBe(k - 1);
      last = leafAt(k);
    }
    expect(leavesAt(10_000_000)).toBeGreaterThan(300);
    const gap = (n: number) => leafAt(leavesAt(n) + 1) - leafAt(leavesAt(n));
    expect(gap(100)).toBeLessThan(40);
    expect(gap(1000)).toBeLessThan(200);
    expect(gap(10_000_000)).toBeLessThan(500_000);
  });

  it("puts every leaf just under the tip when it unfurls", () => {
    for (const k of [1, 10, 100, 300]) {
      const tip = heightAt(leafAt(k));
      expect(tip - leafY(k)).toBeGreaterThan(10);
      expect(tip - leafY(k)).toBeLessThan(20);
    }
  });

  it("describes each leaf from its index alone, so a reload rebuilds the same plant", () => {
    for (const k of [1, 7, 42, 199, 366]) expect(leaf(k)).toEqual(leaf(k));
    expect(leaf(5)).not.toEqual(leaf(6));
    expect(maturity(3, heightAt(10_000))).toBe(1);
    expect(maturity(leavesAt(10_000), heightAt(leafAt(leavesAt(10_000))))).toBeCloseTo(0.6, 5);
  });

  it("gets more interesting the higher it goes", () => {
    const span = (a: number, b: number) => {
      const out = [];
      for (let k = a; k <= b; k++) out.push(leaf(k));
      return out;
    };
    const low = span(1, 10);
    const high = span(300, 366);
    expect(new Set(low.map((l) => l.kind)).size).toBeLessThanOrEqual(2);
    expect(new Set(high.map((l) => l.kind)).size).toBeGreaterThanOrEqual(5);
    expect(new Set(high.map((l) => l.tone)).size).toBeGreaterThan(new Set(low.map((l) => l.tone)).size);
    expect(low.some((l) => l.branch || l.twin || l.variegated)).toBe(false);
    expect(high.some((l) => l.branch > 0)).toBe(true);
    expect(high.some((l) => l.twin)).toBe(true);
    expect(Math.min(...high.map((l) => l.length))).toBeGreaterThan(Math.max(...low.map((l) => l.length)));
    expect(KINDS.every((kind) => span(1, 366).some((l) => l.kind === kind))).toBe(true);
  });

  it("grows birds in nests on its branches from a few hundred thousand, and a flower on the tip at five million", () => {
    const nests = Array.from({ length: leavesAt(10_000_000) }, (_, i) => leaf(i + 1)).filter((l) => l.bird);
    expect(leafAt(nests[0].k)).toBeGreaterThan(100_000);
    expect(leafAt(nests[0].k)).toBeLessThan(1_000_000);
    expect(nests.length).toBeGreaterThan(8);
    expect(nests.every((l) => l.branch > 0)).toBe(true);
    expect(new Set(nests.map((l) => l.bird)).size).toBeGreaterThan(2);
    const h = heightAt(FLOWER_AT);
    const bare = tipTris(tipStart(h), leavesAt(FLOWER_AT), h, new Map());
    const bloom = tipTris(tipStart(h), leavesAt(FLOWER_AT), h, new Map(), 0, { grow: 1, open: 1 });
    expect(bloom.count).toBeGreaterThan(bare.count);
    expect(toMesh(bloom).positions.every(Number.isFinite)).toBe(true);
  });

  it("starts in the pot and goes straight up", () => {
    expect(stemAt(0)).toEqual([0, 0, 0]);
    expect(stemAt(18_000)).toEqual([0, 18_000, 0]);
  });

  it("splits a tall plant into fixed sections under a small rebuilt tip", () => {
    const h = heightAt(10_000_000);
    const cut = tipStart(h);
    expect(cut % SECTION).toBe(0);
    expect(h - cut).toBeLessThan(SECTION + 400);
    const n = leavesAt(10_000_000);
    const tip = tipTris(cut, n, h, new Map());
    expect(tip.count).toBeGreaterThan(0);
    expect(tip.count / 3).toBeLessThan(20_000);
    const sections = Array.from({ length: cut / SECTION }, (_, j) => sectionTris(j, cut, n, h));
    for (const s of sections) {
      expect(s.count / 3).toBeLessThan(40_000);
      const m = toMesh(s);
      expect(m.positions.length).toBe(m.count * 3);
      expect(m.positions.every(Number.isFinite)).toBe(true);
      expect(m.hull.every(Number.isFinite)).toBe(true);
    }
    const again = sectionTris(3, cut, n, h);
    expect(toMesh(again).positions).toEqual(toMesh(sections[3]).positions);
  });

  it("sits in a small pot that stays the same size", () => {
    const pot = potMesh();
    expect(pot.count).toBeGreaterThan(0);
    expect(pot.positions.every(Number.isFinite)).toBe(true);
  });

  it("hides a few special leaves, about one in twenty five, the same ones every time", () => {
    const all = Array.from({ length: leavesAt(10_000_000) }, (_, i) => leaf(i + 1));
    const special = all.filter((l) => l.special);
    expect(special.length / all.length).toBeGreaterThan(1 / 30);
    expect(special.length / all.length).toBeLessThan(1 / 20);
    expect(SPECIALS.every((s) => special.some((l) => l.special === s))).toBe(true);
    expect(leafAt(special[0].k)).toBeLessThan(2_000);
    expect(special.map((l) => l.k)).toEqual(all.filter((l) => leaf(l.k).special).map((l) => l.k));
  });

  it("knows where every leaf is so a tap finds the leaf under it, and nothing where the plant is empty", () => {
    const n = 10_000;
    const h = heightAt(n);
    const tip = tipTris(tipStart(h), leavesAt(n), h, new Map());
    const view = { x: 1000, y: 800, tilt: 0.22, fit: 1 };
    const leaves = tip.hits.filter((x) => x.part === "leaf");
    expect(leaves.length).toBeGreaterThan(10);
    for (const l of leaves.slice(0, 8)) {
      const [x, y] = toScreen(view, l.pts[2]);
      const found = pick(tip.hits, view, x, y);
      expect(found?.part).toBe("leaf");
    }
    const [sx, sy] = toScreen(view, stemAt(h - 40));
    expect(pick(tip.hits, view, sx, sy)?.part).toMatch(/stem|leaf/);
    expect(pick(tip.hits, view, view.x - 600, view.y - 300)).toBeNull();
    expect(pick(tip.hits, view, view.x, view.y - h - 200)).toBeNull();
    expect(center(view, leaves[0])[1]).toBeLessThan(view.y);
  });

  it("takes a leaf out of its section while it moves on its own and puts it back after", () => {
    const n = 100_000;
    const h = heightAt(n);
    const cut = tipStart(h);
    const k = 13;
    const j = Math.floor(leafY(k) / SECTION);
    const whole = sectionTris(j, cut, leavesAt(n), h);
    const without = sectionTris(j, cut, leavesAt(n), h, new Set([k]));
    const alone = eventTris(k, h, { grow: 1, open: 1, swing: 0.3 });
    expect(without.hits.some((x) => x.k === k)).toBe(false);
    expect(whole.hits.some((x) => x.k === k)).toBe(true);
    expect(alone.hits.some((x) => x.k === k && x.part === "leaf")).toBe(true);
    const dry = eventTris(k, h, { grow: 1, open: 1, dew: 0 });
    const wet = eventTris(k, h, { grow: 1, open: 1 });
    expect(wet.count).toBeGreaterThan(dry.count);
  });

  it("lets a tap find each seed leaf on the sprout, and lifts one out to move on its own", () => {
    const h = heightAt(PLANT_AT);
    const view = { x: 300, y: 700, tilt: 0.22, fit: 1 };
    const sprout = tipTris(tipStart(h), 0, h, new Map());
    for (const k of SEEDS) {
      const seed = sprout.hits.find((x) => x.k === k && x.part === "leaf")!;
      const [x, y] = toScreen(view, seed.pts[2]);
      expect(pick(sprout.hits, view, x, y)).toBe(seed);
    }
    const [a, b] = SEEDS;
    const without = tipTris(tipStart(h), 0, h, new Map(), 0, null, new Set([a]));
    expect(without.hits.some((x) => x.k === a)).toBe(false);
    expect(without.hits.some((x) => x.k === b)).toBe(true);
    expect(without.count).toBeLessThan(sprout.count);
    const alone = eventTris(a, h, { grow: 1.2, open: 1, swing: 0.3 });
    expect(alone.hits.map((x) => [x.k, x.part])).toEqual([[a, "leaf"]]);
    expect(alone.p.every(Number.isFinite)).toBe(true);
  });
});
