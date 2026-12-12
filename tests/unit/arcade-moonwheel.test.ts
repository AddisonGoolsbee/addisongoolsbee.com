import { describe, expect, it } from "vitest";
import { BOARD, place, settle, straight } from "../../src/worlds/arcade/games/moonwheel/rules";

const spot = (label: string) => BOARD.find((b) => b.label === label)!.spot;

describe("moonwheel bets", () => {
  it("lays out nine outside spots that cover every number but zero", () => {
    expect(BOARD).toHaveLength(9);
    const covered = new Set(BOARD.flatMap((b) => b.spot.numbers));
    expect(covered.has(0)).toBe(false);
    expect(covered.size).toBe(36);
  });

  it("stacks chips on the same spot", () => {
    const bets = place(place([], straight(17), 5), straight(17), 10);
    expect(bets).toEqual([{ spot: straight(17), amount: 15 }]);
  });

  it("pays a straight 35 to 1, rose even money and dozens 2 to 1, and zero takes the outside", () => {
    const bets = place(place(place([], straight(32), 10), spot("Rose"), 10), spot("13–24"), 10);
    expect(settle(bets, 32)).toEqual({ gross: 360 + 20, staked: 30 });
    expect(settle(bets, 14)).toEqual({ gross: 20 + 30, staked: 30 });
    expect(settle(bets, 0)).toEqual({ gross: 0, staked: 30 });
  });
});
