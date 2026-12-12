import { describe, expect, it } from "vitest";
import { createRng } from "../../src/vendor/chipstack/lib/rng";
import { boardOf, COLUMNS, LADDER, layout, prize } from "../../src/worlds/arcade/games/twin-peek/rules";

describe("twin peek", () => {
  it("lays every board out in pairs on a full grid", () => {
    const rng = createRng(5);
    for (const { pairs } of LADDER) {
      const b = layout(rng, pairs);
      expect(b).toHaveLength(pairs * 2);
      expect(b.length % COLUMNS[pairs]).toBe(0);
      const counts = new Map<string, number>();
      for (const p of b) counts.set(p, (counts.get(p) ?? 0) + 1);
      for (const n of counts.values()) expect(n % 2).toBe(0);
    }
  });

  it("shuffles the pairs apart", () => {
    const rng = createRng(8);
    const apart = Array.from({ length: 40 }, () => layout(rng, 3)).filter((b) => b[0] !== b[1] || b[2] !== b[3]);
    expect(apart.length).toBeGreaterThan(30);
  });

  it("gets harder each board: never fewer cards, fewer misses per pair, a shorter peek", () => {
    for (let i = 1; i < LADDER.length; i++) {
      expect(LADDER[i].pairs).toBeGreaterThanOrEqual(LADDER[i - 1].pairs);
      expect(LADDER[i].misses / LADDER[i].pairs).toBeLessThan(LADDER[i - 1].misses / LADDER[i - 1].pairs);
      expect(LADDER[i].peek).toBeLessThan(LADDER[i - 1].peek);
    }
    expect(boardOf(40)).toBe(LADDER[LADDER.length - 1]);
  });

  it("pays more for each board cleared", () => {
    expect([1, 2, 5].map((b) => prize(b, 3))).toEqual([3, 6, 15]);
  });
});
