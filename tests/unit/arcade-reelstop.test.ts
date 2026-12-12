import { describe, expect, it } from "vitest";
import { PAYTABLE, REEL_WEIGHTS, SYMBOLS } from "../../src/vendor/chipstack/slots/config";
import { at, FACE, score, STRIPS, view } from "../../src/worlds/arcade/games/reelstop/rules";

describe("reelstop reels", () => {
  it("builds one fixed strip per reel from the weights, every symbol present", () => {
    expect(STRIPS).toHaveLength(5);
    STRIPS.forEach((strip, r) => {
      for (const [i, s] of SYMBOLS.entries()) expect(strip.filter((x) => x === s).length).toBe(Math.max(1, Math.round(REEL_WEIGHTS[r][i] / 3)));
    });
    expect(new Set(Object.values(FACE)).size).toBe(SYMBOLS.length);
  });

  it("wraps stops in both directions", () => {
    const n = STRIPS[0].length;
    expect(at(STRIPS[0], -1)).toBe(STRIPS[0][n - 1]);
    expect(at(STRIPS[0], n)).toBe(STRIPS[0][0]);
    expect(view([0, 0, 0, 0, 0])[2]).toEqual([STRIPS[2][0], STRIPS[2][1], STRIPS[2][2]]);
  });

  it("pays five planets across the middle by the borrowed table, scaled to the bet", () => {
    const stops = STRIPS.map((s) => s.indexOf("SEVEN") - 1);
    const { wins, gross } = score(stops, 20);
    const middle = wins.find((w) => w.lineIndex === 0)!;
    expect(middle).toMatchObject({ symbol: "SEVEN", count: 5, amount: PAYTABLE.SEVEN[2] });
    expect(gross).toBe(wins.reduce((s, w) => s + w.amount, 0));
    expect(score(stops, 5).gross).toBe(Math.floor((wins.reduce((s, w) => s + w.amount, 0) * 5) / 20));
  });
});
