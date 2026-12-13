import { describe, expect, it } from "vitest";
import { createRng } from "../../src/worlds/arcade/casino/rng";
import type { Picture } from "../../src/worlds/arcade/casino/glyphs";
import { BEST, bestHolds, compare, HANDS, houseHolds, NAIVE, payout, RANDOM, raiseWorth, returnOf, shapeOf, shuffled } from "../../src/worlds/arcade/games/hold-five/rules";

const h = (s: string) => s.split(" ") as Picture[];

describe("hold five", () => {
  it("deals from thirty picture cards, five of each", () => {
    const deck = shuffled(createRng(1));
    expect(deck).toHaveLength(30);
    expect(new Set(deck).size).toBe(6);
  });

  it("names every hand shape", () => {
    const name = (s: string) => HANDS[shapeOf(h(s))];
    expect(name("saucer comet moon rocket planet")).toBe("High card");
    expect(name("moon moon comet rocket planet")).toBe("One pair");
    expect(name("moon moon comet comet planet")).toBe("Two pairs");
    expect(name("moon moon moon comet planet")).toBe("Three of a kind");
    expect(name("moon moon moon comet comet")).toBe("Full house");
    expect(name("moon moon moon moon comet")).toBe("Four of a kind");
    expect(name("crystal crystal crystal crystal crystal")).toBe("Five of a kind");
  });

  it("breaks ties by picture rank, then by the side cards", () => {
    expect(compare(h("crystal crystal saucer comet moon"), h("saucer saucer crystal planet rocket"))).toBeGreaterThan(0);
    expect(compare(h("moon moon crystal comet saucer"), h("moon moon planet comet saucer"))).toBeGreaterThan(0);
    expect(compare(h("moon moon crystal comet saucer"), h("moon moon crystal saucer comet"))).toBe(0);
  });

  it("pays three or better, gives coins back on a small win or a tie, keeps the stake on a loss", () => {
    const low = h("saucer comet moon rocket planet");
    expect(payout(h("moon moon moon comet planet"), low, 3)).toBe(6);
    expect(payout(h("moon moon moon moon comet"), low, 1)).toBe(5);
    expect(payout(h("rocket rocket comet saucer planet"), low, 2)).toBe(2);
    expect(payout(low, low, 2)).toBe(2);
    expect(payout(low, h("rocket rocket comet saucer planet"), 2)).toBe(0);
  });

  it("the house keeps its pairs; the sharp player breaks two pairs and full houses and raises on three or better", () => {
    expect(houseHolds(h("moon moon comet comet planet"))).toEqual([true, true, true, true, false]);
    expect(bestHolds(h("moon moon comet comet planet"))).toEqual([true, true, false, false, false]);
    expect(bestHolds(h("moon moon moon comet comet"))).toEqual([true, true, true, false, false]);
    expect(bestHolds(h("saucer comet moon rocket crystal"))).toEqual([false, false, false, false, true]);
    expect(raiseWorth(h("moon moon moon comet planet"))).toBe(true);
    expect(raiseWorth(h("crystal crystal planet planet comet"))).toBe(false);
  });

  it("has a house edge against plain play and an edge for the sharp player", () => {
    const naive = returnOf(createRng("naive"), NAIVE, 60_000);
    const best = returnOf(createRng("best"), BEST, 60_000);
    const random = returnOf(createRng("random"), RANDOM(createRng(3)), 20_000);
    console.log(`hold-five return per coin staked: random ${random.toFixed(3)}, house rule ${naive.toFixed(3)}, best ${best.toFixed(3)}`);
    expect(random).toBeLessThan(0.6);
    expect(naive).toBeGreaterThan(0.9);
    expect(naive).toBeLessThan(0.96);
    expect(best).toBeGreaterThan(1.05);
    expect(best).toBeLessThan(1.13);
  });
});
