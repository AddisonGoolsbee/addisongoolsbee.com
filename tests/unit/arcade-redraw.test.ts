import { describe, expect, it } from "vitest";
import type { Card } from "../../src/vendor/chipstack/videopoker/cards";
import { compare, dealerHolds, NAMES, payout, strength } from "../../src/worlds/arcade/games/redraw/rules";

const h = (s: string): Card[] => s.split(" ").map((c) => ({ rank: c[0], suit: c[1] }) as Card);

describe("redraw hands", () => {
  it("names every category, including low pairs", () => {
    expect(NAMES[strength(h("2s 2h 5d 9c Kh"))[0]]).toBe("Pair");
    expect(NAMES[strength(h("2s 4h 5d 9c Kh"))[0]]).toBe("High card");
    expect(NAMES[strength(h("As Ks Qs Js Ts"))[0]]).toBe("Straight flush");
    expect(NAMES[strength(h("3s 3h 3d 9c 9h"))[0]]).toBe("Full house");
  });

  it("breaks ties on kickers and treats the ace-low straight as five high", () => {
    expect(compare(h("Ks Kh 5d 4c 2h"), h("Kd Kc 5s 3c 2d"))).toBeGreaterThan(0);
    expect(compare(h("9s 9h 4d 4c 2h"), h("9d 9c 4s 4h 3d"))).toBeLessThan(0);
    expect(compare(h("As 2h 3d 4c 5h"), h("2s 3h 4d 5c 6h"))).toBeLessThan(0);
    expect(compare(h("As Kh Qd Jc Th"), h("Ad Kc Qs Js Td"))).toBe(0);
    expect(compare(h("2s 7s 9s Js Ks"), h("As Kh Qd Jc Th"))).toBeGreaterThan(0);
  });

  it("lets the house keep pairs, four to a flush, or its two best courts", () => {
    expect(dealerHolds(h("9s 9h 4d Kc 2h"))).toEqual([true, true, false, false, false]);
    expect(dealerHolds(h("2s 7s 9s Js Kh"))).toEqual([true, true, true, true, false]);
    expect(dealerHolds(h("2s 7h Qs Ad 4c"))).toEqual([false, false, true, true, false]);
    expect(dealerHolds(h("2s 3h 4s 5d 6c"))).toEqual([true, true, true, true, true]);
  });

  it("pays even money on a plain win and more for strong hands", () => {
    expect(payout(h("As 2h 5d 9c Kh"), h("Qs 2d 5h 9s Jh"), 10)).toBe(20);
    expect(payout(h("9s 9h 4d 4c 2h"), h("Qs Qd 5h 9d Jh"), 10)).toBe(30);
    expect(payout(h("2s 7s 9s Js Ks"), h("Qs Qd 5h 9d Jh"), 10)).toBe(70);
    expect(payout(h("As Kh Qd Jc Th"), h("Ad Kc Qs Js Td"), 10)).toBe(10);
    expect(payout(h("2s 3h 4d 5c 7h"), h("Ad Kc Qs Js 9d"), 10)).toBe(0);
  });
});
