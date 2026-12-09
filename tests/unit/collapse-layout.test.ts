import { describe, expect, it } from "vitest";
import {
  area,
  centroid,
  lineBoxes,
  occurrenceKeys,
  placeCord,
  planFall,
  riseDelays,
  shardCount,
  shatter,
  split,
  visibleFraction,
  wordSpans,
  type Box,
} from "../../src/features/collapse/layout";
import { settled, springStep } from "../../src/features/collapse/spring";

const box = (left: number, top: number, width: number, height: number): Box => ({ left, top, width, height });

const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

describe("splitting the card into pieces", () => {
  it("finds every word with its character offsets", () => {
    expect(wordSpans("  Hey there!\nI'm  an")).toEqual([
      { start: 2, end: 5, text: "Hey" },
      { start: 6, end: 12, text: "there!" },
      { start: 13, end: 16, text: "I'm" },
      { start: 18, end: 20, text: "an" },
    ]);
    expect(wordSpans("   ")).toEqual([]);
  });

  it("merges rects on one line and keeps separate lines apart", () => {
    const lines = lineBoxes([box(10, 100, 20, 18), box(30, 101, 15, 17), box(0, 0, 0, 0), box(5, 130, 40, 18)]);
    expect(lines).toEqual([box(10, 100, 35, 18), box(5, 130, 40, 18)]);
  });

  it("measures how much of a word is inside the scroll clip", () => {
    const clip = box(0, 0, 100, 100);
    expect(visibleFraction(box(10, 10, 20, 10), clip)).toBe(1);
    expect(visibleFraction(box(90, 10, 20, 10), clip)).toBe(0.5);
    expect(visibleFraction(box(10, 120, 20, 10), clip)).toBe(0);
  });

  it("keys repeated words by occurrence so pieces pair with their homes", () => {
    expect(occurrenceKeys(["w:the", "w:a", "w:the", "card"])).toEqual(["w:the#0", "w:a#0", "w:the#1", "card#0"]);
  });
});

describe("placing the cord", () => {
  const cases = [
    { name: "1440x900", logo: box(24, 15, 48, 48), nav: box(1117, 23, 74, 32), card: box(648, 154, 720, 592) },
    { name: "1024x768", logo: box(24, 15, 48, 48), nav: box(701, 23, 74, 32), card: box(461, 96, 512, 576) },
    { name: "390x844", logo: box(15, 15, 40, 40), nav: box(137, 19, 67, 32), card: box(24, 75, 342, 526) },
  ];
  for (const c of cases) {
    it(`hangs clear of the logo, nav and card at ${c.name}`, () => {
      const { x, length } = placeCord(c.logo, c.nav, c.card);
      expect(x - 14).toBeGreaterThan(c.logo.left + c.logo.width);
      expect(x + 14).toBeLessThan(c.nav.left);
      expect(length + 30).toBeLessThan(c.card.top);
      expect(length).toBeGreaterThanOrEqual(34);
    });
  }
});

describe("the fall schedule", () => {
  const card = box(600, 150, 700, 600);
  const pieces = [
    { kind: "top" as const, box: box(20, 15, 40, 40) },
    { kind: "card" as const, box: card },
    { kind: "word" as const, box: box(640, 200, 60, 20) },
    { kind: "word" as const, box: box(640, 700, 60, 20) },
  ];
  const plan = planFall(pieces, card, () => 0.5);

  it("shivers, swings the card on one pin, drops it, then lets the words go bottom first", () => {
    expect(plan.firstPin).toBeGreaterThan(plan.shiver);
    expect(plan.secondPin).toBeGreaterThan(plan.firstPin);
    expect(plan.delays[0]).toBeLessThan(plan.secondPin);
    expect(plan.delays[3]).toBeGreaterThan(plan.secondPin);
    expect(plan.delays[3]).toBeLessThan(plan.delays[2]);
  });

  it("rebuilds the card first, then the nav, then the words in reading order", () => {
    const d = riseDelays(["card", "card", "top", "word", "solid", "word"]);
    expect(d[0]).toBe(0);
    expect(d[1]).toBeGreaterThan(d[0]);
    expect(d[2]).toBeGreaterThan(d[1]);
    expect(d[3]).toBeGreaterThan(d[2]);
    expect(d[4]).toBeGreaterThan(d[3]);
    expect(d[5]).toBeGreaterThan(d[4]);
  });
});

describe("shattering the card", () => {
  it("cuts a convex polygon in two along a line", () => {
    const [a, b] = split(
      [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
      ],
      [5, 5],
      Math.PI / 2,
    );
    expect(Math.abs(area(a))).toBeCloseTo(50);
    expect(Math.abs(area(b))).toBeCloseTo(50);
  });

  it("finds the centroid of a polygon", () => {
    const [x, y] = centroid([
      [0, 0],
      [6, 0],
      [0, 6],
    ]);
    expect(x).toBeCloseTo(2);
    expect(y).toBeCloseTo(2);
  });

  it("breaks the card into convex shards that tile it exactly", () => {
    const w = 720;
    const h = 592;
    const n = shardCount(w, h);
    const shards = shatter(w, h, n, seeded(7));
    expect(shards).toHaveLength(n);
    const total = shards.reduce((sum, p) => sum + Math.abs(area(p)), 0);
    expect(total).toBeCloseTo(w * h, 3);
    for (const p of shards) {
      expect(Math.abs(area(p))).toBeGreaterThan((w * h) / n / 8);
      for (const [x, y] of p) {
        expect(x).toBeGreaterThanOrEqual(-1e-9);
        expect(x).toBeLessThanOrEqual(w + 1e-9);
        expect(y).toBeGreaterThanOrEqual(-1e-9);
        expect(y).toBeLessThanOrEqual(h + 1e-9);
      }
      const signs = new Set<number>();
      for (let i = 0; i < p.length; i++) {
        const [ax, ay] = p[i];
        const [bx, by] = p[(i + 1) % p.length];
        const [cx, cy] = p[(i + 2) % p.length];
        const cross = (bx - ax) * (cy - by) - (by - ay) * (cx - bx);
        if (Math.abs(cross) > 1e-6) signs.add(Math.sign(cross));
      }
      expect(signs.size).toBe(1);
    }
  });

  it("uses more shards for a bigger card, within bounds", () => {
    expect(shardCount(342, 526)).toBeGreaterThanOrEqual(8);
    expect(shardCount(720, 592)).toBeGreaterThan(shardCount(342, 526));
    expect(shardCount(4000, 4000)).toBe(22);
  });
});

describe("the reassembly spring", () => {
  it("overshoots its home visibly and then settles on it", () => {
    const s = { value: 600, velocity: 0 };
    let lowest = Infinity;
    let time = 0;
    while (!settled(s, 100, 0.35, 14) && time < 5) {
      springStep(s, 100, 10, 0.5, 1 / 60);
      lowest = Math.min(lowest, s.value);
      time += 1 / 60;
    }
    expect(100 - lowest).toBeGreaterThan(40);
    expect(time).toBeLessThan(2);
  });
});
