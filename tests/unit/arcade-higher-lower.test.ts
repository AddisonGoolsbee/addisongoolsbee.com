import { describe, expect, it } from "vitest";
import { createRng } from "../../src/worlds/arcade/casino/rng";
import { COPIES, countsOf, HOLES, freshShoe, LADDER, odds, PLAYERS, potFor, RANKS, returnOf, TOP, wins } from "../../src/worlds/arcade/games/higher-lower/rules";

describe("higher lower", () => {
  it("fills a shoe with every number the same number of times", () => {
    const shoe = freshShoe(createRng(1));
    expect(shoe).toHaveLength(RANKS * COPIES + HOLES);
    expect(countsOf(shoe).slice(1).every((n) => n === COPIES)).toBe(true);
    expect(countsOf(shoe)[0]).toBe(HOLES);
  });

  it("a same number or the black hole loses either way and the ladder only climbs", () => {
    expect(wins("higher", 4, 0)).toBe(false);
    expect(wins("lower", 4, 0)).toBe(false);
    expect(wins("higher", 4, 4)).toBe(false);
    expect(wins("lower", 4, 4)).toBe(false);
    expect(wins("higher", 4, 5)).toBe(true);
    for (let k = 1; k <= TOP; k++) expect(LADDER[k]).toBeGreaterThanOrEqual(LADDER[k - 1]);
    expect(potFor(99, 2)).toBe(2 * LADDER[TOP]);
  });

  it("reads the odds from what is left in the shoe", () => {
    const o = odds(5, [1, 2, 6]);
    expect(o.lower).toBeCloseTo(2 / 3);
    expect(o.higher).toBeCloseTo(1 / 3);
  });

  it("guessing loses, a hunch loses slowly, and counting the shoe wins", () => {
    const r = (name: keyof typeof PLAYERS) => returnOf(createRng(name), PLAYERS[name](createRng(9)), 60_000);
    const [random, hunch, face, counter] = [r("random"), r("hunch"), r("face"), r("counter")];
    console.log(`higher-lower return per coin: random ${random.toFixed(3)}, hunch ${hunch.toFixed(3)}, face odds ${face.toFixed(3)}, counter ${counter.toFixed(3)}`);
    expect(random).toBeLessThan(0.6);
    expect(hunch).toBeLessThan(0.95);
    expect(face).toBeLessThan(1.06);
    expect(face).toBeGreaterThan(hunch);
    expect(counter).toBeGreaterThan(1.08);
  });
});
