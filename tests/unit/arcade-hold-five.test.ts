import { describe, expect, it } from "vitest";
import { createRng } from "../../src/vendor/chipstack/lib/rng";
import type { Picture } from "../../src/worlds/arcade/casino/glyphs";
import { capFor, compare, dealerHolds, HANDS, payout, shuffled, strength } from "../../src/worlds/arcade/games/hold-five/rules";

const h = (s: string) => s.split(" ") as Picture[];

describe("hold five", () => {
  it("deals from thirty picture cards, five of each", () => {
    const deck = shuffled(createRng(1));
    expect(deck).toHaveLength(30);
    expect(new Set(deck).size).toBe(6);
  });

  it("names every hand shape", () => {
    const name = (s: string) => HANDS[strength(h(s))[0]];
    expect(name("saucer comet moon rocket planet")).toBe("Nothing");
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

  it("pays the bet times the hand on a win, the bet back on a tie, nothing on a loss", () => {
    expect(payout(h("moon moon moon comet comet"), h("saucer saucer comet moon rocket"), 3)).toBe(6);
    expect(payout(h("moon moon crystal comet saucer"), h("moon moon crystal saucer comet"), 2)).toBe(2);
    expect(payout(h("saucer comet moon rocket planet"), h("moon moon crystal saucer comet"), 4)).toBe(0);
  });

  it("lets a win streak raise the stake cap up to five", () => {
    expect([0, 1, 2, 3, 9].map(capFor)).toEqual([2, 3, 4, 5, 5]);
  });

  it("has the dealer keep groups, or a high lone card", () => {
    expect(dealerHolds(h("moon comet moon saucer rocket"))).toEqual([true, false, true, false, false]);
    expect(dealerHolds(h("saucer comet moon crystal rocket"))).toEqual([false, false, false, true, false]);
    expect(dealerHolds(h("saucer comet moon rocket comet"))).toEqual([false, true, false, false, true]);
  });

  it("returns about the stake when you hold like the dealer", () => {
    const rng = createRng(7);
    let back = 0;
    const n = 20000;
    for (let i = 0; i < n; i++) {
      const deck = shuffled(rng);
      const draw = (cards: Picture[]) => {
        const keep = dealerHolds(cards);
        return cards.map((c, k) => (keep[k] ? c : deck.pop()!));
      };
      const you = deck.splice(-5);
      const house = deck.splice(-5);
      back += payout(draw(you), draw(house), 1);
    }
    const rtp = back / n;
    expect(rtp).toBeGreaterThan(0.95);
    expect(rtp).toBeLessThan(1.15);
  });
});
