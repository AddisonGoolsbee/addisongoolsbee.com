import { describe, expect, it } from "vitest";
import type { Card, Rank } from "../../src/vendor/chipstack/blackjack/engine";
import { canDouble, canSplit, dealerMustDraw, finished, settleRound, type Hand } from "../../src/worlds/arcade/games/bust/rules";

let id = 0;
const cards = (...ranks: Rank[]): Card[] => ranks.map((rank) => ({ rank, suit: "S", id: id++ }));
const hand = (ranks: Rank[], wager = 10, natural = false): Hand => ({ cards: cards(...ranks), wager, natural, done: false });

describe("bust rules", () => {
  it("splits a pair of equal value once, when you can cover it", () => {
    expect(canSplit([hand(["K", "Q"])], 10)).toBe(true);
    expect(canSplit([hand(["8", "9"])], 10)).toBe(false);
    expect(canSplit([hand(["8", "8"])], 9)).toBe(false);
    expect(canSplit([hand(["8"]), hand(["8"])], 100)).toBe(false);
  });

  it("doubles only on the first two cards", () => {
    expect(canDouble(hand(["5", "6"]), 10)).toBe(true);
    expect(canDouble(hand(["5", "6", "2"]), 10)).toBe(false);
    expect(canDouble(hand(["5", "6"]), 5)).toBe(false);
  });

  it("ends a hand at twenty-one or over", () => {
    expect(finished(hand(["K", "A"]))).toBe(true);
    expect(finished(hand(["K", "Q", "5"]))).toBe(true);
    expect(finished(hand(["K", "5"]))).toBe(false);
  });

  it("makes the house draw to seventeen unless every hand is already decided", () => {
    expect(dealerMustDraw(cards("10", "6"), [hand(["10", "8"])])).toBe(true);
    expect(dealerMustDraw(cards("A", "6"), [hand(["10", "8"])])).toBe(false);
    expect(dealerMustDraw(cards("10", "6"), [hand(["10", "8", "9"])])).toBe(false);
    expect(dealerMustDraw(cards("10", "6"), [hand(["A", "K"], 10, true)])).toBe(false);
  });

  it("settles naturals at 3:2, busts at nothing and split hands one by one", () => {
    expect(settleRound([hand(["A", "K"], 10, true)], cards("10", "9"))).toMatchObject({ gross: 25, staked: 10, outcomes: ["blackjack"] });
    expect(settleRound([hand(["K", "Q", "5"])], cards("10", "9", "5"))).toMatchObject({ gross: 0, outcomes: ["bust"] });
    expect(settleRound([hand(["10", "9"]), hand(["10", "7"])], cards("10", "8"))).toMatchObject({ gross: 20, staked: 20, outcomes: ["win", "lose"] });
    expect(settleRound([hand(["10", "8"], 20)], cards("10", "8"))).toMatchObject({ gross: 20, outcomes: ["push"] });
  });
});
