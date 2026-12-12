import { describe, expect, it } from "vitest";
import { PICTURES } from "../../src/worlds/arcade/casino/glyphs";
import { cellAt, CORNERS, payout, RING, SIDES, sideOf, spotsFor, wins } from "../../src/worlds/arcade/games/lamp-loop/rules";

describe("lamp loop", () => {
  it("walks sixteen lamps clockwise round a five by five ring", () => {
    const cells = RING.map((_, i) => cellAt(i).join(","));
    expect(new Set(cells).size).toBe(16);
    expect(CORNERS.map((c) => cellAt(c))).toEqual([[0, 0], [4, 0], [4, 4], [0, 4]]);
    for (let i = 0; i < 16; i++) {
      const [a, b] = [cellAt(i), cellAt((i + 1) % 16)];
      expect(Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1])).toBe(1);
    }
  });

  it("gives each side five lamps, corners shared", () => {
    for (const s of SIDES) expect(RING.filter((_, i) => sideOf(s, i))).toHaveLength(5);
    expect(sideOf("left", 0)).toBe(true);
    expect(sideOf("top", 0)).toBe(true);
  });

  it("returns close to the stake on every spot, and never more than it", () => {
    for (const spot of spotsFor()) {
      const rtp = RING.reduce((s, _, i) => s + wins(spot, i), 0) / 16;
      expect(rtp).toBeGreaterThanOrEqual(0.85);
      expect(rtp).toBeLessThanOrEqual(1);
    }
    expect(spotsFor()).toHaveLength(SIDES.length + CORNERS.length + PICTURES.length);
  });

  it("adds up every bet the lamp lands on", () => {
    const bets = [
      { spot: { kind: "side", side: "top" } as const, coins: 2 },
      { spot: { kind: "corner", cell: 0 } as const, coins: 1 },
      { spot: { kind: "picture", p: "crystal" } as const, coins: 1 },
      { spot: { kind: "picture", p: "saucer" } as const, coins: 3 },
    ];
    expect(payout(bets, 0)).toBe(2 * 3 + 15 + 15);
    expect(payout(bets, 1)).toBe(2 * 3 + 3 * 3);
    expect(payout(bets, 9)).toBe(3 * 3);
  });
});
