import { describe, expect, it } from "vitest";
import { FLOWER_AT, heightAt, KINDS, leaf, leafAt, leafY, leavesAt, maturity, PLANT_AT, stemAt } from "../../src/features/plant/model";
import { SECTION, sectionTris, tipStart, tipTris } from "../../src/features/plant/mesh";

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
    expect(bloom.p.every(Number.isFinite)).toBe(true);
  });

  it("starts at the rock and drifts in from the corner", () => {
    expect(stemAt(0).map((v) => Math.abs(v) < 1e-9)).toEqual([true, true, true]);
    expect(stemAt(18_000)[0]).toBeLessThan(-30);
    expect(Math.abs(stemAt(18_000)[2])).toBeLessThan(60);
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
      expect(s.p.every(Number.isFinite)).toBe(true);
      expect(s.h.every(Number.isFinite)).toBe(true);
    }
    const again = sectionTris(3, cut, n, h);
    expect(again.p).toEqual(sections[3].p);
  });
});
