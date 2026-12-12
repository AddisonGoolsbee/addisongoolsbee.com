import { describe, expect, it } from "vitest";
import { createRng } from "../../src/vendor/chipstack/lib/rng";
import { GLYPHS } from "../../src/worlds/arcade/casino/glyphs";
import { COLS, layout, MOVES, payout, ROWS } from "../../src/worlds/arcade/games/twinstars/rules";

describe("twinstars board", () => {
  it("deals every symbol exactly twice into the grid", () => {
    const board = layout(createRng(7));
    expect(board).toHaveLength(COLS * ROWS);
    for (const g of GLYPHS) expect(board.filter((x) => x === g)).toHaveLength(2);
    expect(layout(createRng(8))).not.toEqual(board);
  });

  it("pays by pairs found inside the move limit", () => {
    expect(MOVES).toBeLessThan(COLS * ROWS);
    expect(payout(9, 10)).toBe(30);
    expect(payout(8, 10)).toBe(20);
    expect(payout(7, 10)).toBe(10);
    expect(payout(6, 10)).toBe(0);
  });
});
