import { describe, expect, it } from "vitest";
import { createRng } from "../../src/vendor/chipstack/lib/rng";
import type { Picture } from "../../src/worlds/arcade/casino/glyphs";
import { anyPair, canClear, clear, COLS, multiplier, neighbours, ROWS, shuffled } from "../../src/worlds/arcade/games/pair-drift/rules";

const cards = (ps: Picture[]) => ps.map((p) => ({ p }));

describe("pair drift", () => {
  it("uses thirty six cards for a twenty card grid", () => {
    expect(shuffled(createRng(3))).toHaveLength(36);
    expect(COLS * ROWS).toBe(20);
  });

  it("clears only matching side by side or stacked neighbours, never diagonals or row wraps", () => {
    expect(neighbours(0, 1)).toBe(true);
    expect(neighbours(0, COLS)).toBe(true);
    expect(neighbours(0, COLS + 1)).toBe(false);
    expect(neighbours(COLS - 1, COLS)).toBe(false);
    const g = cards(["moon", "moon", "comet", "saucer", "rocket"]);
    expect(canClear(g, 0, 1)).toBe(true);
    expect(canClear(g, 1, 2)).toBe(false);
    expect(canClear(g, 0, 0)).toBe(false);
  });

  it("slides the rest up in reading order and refills the tail from the deck", () => {
    const g = cards(Array.from({ length: 20 }, (_, i) => (["moon", "comet", "saucer", "rocket"] as Picture[])[i % 4]));
    g[1] = { p: "moon" };
    const deck = cards(["crystal", "planet", "saucer"]);
    const next = clear(g, deck, 0, 1);
    expect(next.grid).toHaveLength(20);
    expect(next.grid[0]).toBe(g[2]);
    expect(next.grid.slice(-2).map((c) => c.p)).toEqual(["crystal", "planet"]);
    expect(next.deck.map((c) => c.p)).toEqual(["saucer"]);
  });

  it("ends when no pair is left touching", () => {
    expect(anyPair(cards(["moon", "comet", "moon", "comet", "moon"]))).toBe(false);
    expect(anyPair(cards(["moon", "comet", "saucer", "rocket", "planet", "moon"]))).toBe(true);
  });

  it("pays by how few cards are left", () => {
    expect([0, 4, 5, 10, 11, 30].map(multiplier)).toEqual([8, 3, 1, 1, 0, 0]);
  });

  it("returns a little under the stake for a player who clears pairs at random", () => {
    const rng = createRng(11);
    let back = 0;
    const n = 4000;
    for (let i = 0; i < n; i++) {
      const all = cards(shuffled(rng));
      let grid = all.slice(0, 20);
      let deck = all.slice(20);
      for (;;) {
        const moves: [number, number][] = [];
        for (let a = 0; a < grid.length; a++) for (const b of [a + 1, a + COLS]) if (canClear(grid, a, b)) moves.push([a, b]);
        if (!moves.length) break;
        const [a, b] = rng.pick(moves);
        ({ grid, deck } = clear(grid, deck, a, b));
      }
      back += multiplier(grid.length + deck.length);
    }
    const rtp = back / n;
    expect(rtp).toBeGreaterThan(0.6);
    expect(rtp).toBeLessThan(1.1);
  });
});
