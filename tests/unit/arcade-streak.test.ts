import { describe, expect, it } from "vitest";
import type { Card } from "../../src/vendor/chipstack/videopoker/cards";
import { EDGE, judge, odds } from "../../src/worlds/arcade/games/streak/rules";

const c = (s: string) => ({ rank: s[0], suit: s[1] }) as Card;

describe("streak odds", () => {
  it("prices each call from the cards still in the deck", () => {
    const rest = ["2s", "3s", "Ks", "Ah", "9d", "9h"].map(c);
    const o = odds(rest, c("9c"));
    expect(o.higher).toBe(Math.floor((EDGE * 4 * 100) / 2) / 100);
    expect(o.lower).toBe(Math.floor((EDGE * 4 * 100) / 2) / 100);
    expect(odds(["2s", "3s"].map(c), c("As")).higher).toBe(0);
  });

  it("calls a tie neither right nor wrong", () => {
    expect(judge(c("9c"), c("Ks"), "higher")).toBe("right");
    expect(judge(c("9c"), c("Ks"), "lower")).toBe("wrong");
    expect(judge(c("9c"), c("9s"), "lower")).toBe("same");
    expect(judge(c("Ac"), c("2s"), "lower")).toBe("right");
  });
});
