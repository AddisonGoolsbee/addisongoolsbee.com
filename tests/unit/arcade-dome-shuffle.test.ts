import { describe, expect, it } from "vitest";
import { createRng } from "../../src/vendor/chipstack/lib/rng";
import { follow, plan, potAfter, ROUNDS, swapMs, swapsFor } from "../../src/worlds/arcade/games/dome-shuffle/rules";

describe("dome shuffle", () => {
  it("swaps two different domes every move", () => {
    const rng = createRng(9);
    for (let r = 0; r < ROUNDS; r++) {
      const p = plan(rng, r);
      expect(p).toHaveLength(swapsFor(r));
      for (const [a, b] of p) expect(a).not.toBe(b);
    }
  });

  it("follows the gem through the swaps", () => {
    expect(follow(0, [[0, 1]])).toBe(1);
    expect(follow(0, [[1, 2]])).toBe(0);
    expect(follow(2, [[0, 2], [0, 1], [1, 2]])).toBe(2);
  });

  it("speeds up and adds swaps each round, never faster than a human can follow", () => {
    for (let r = 1; r < ROUNDS; r++) {
      expect(swapsFor(r)).toBeGreaterThan(swapsFor(r - 1));
      expect(swapMs(r)).toBeLessThanOrEqual(swapMs(r - 1));
    }
    expect(swapMs(99)).toBe(150);
  });

  it("doubles the pot each find", () => {
    expect([0, 1, 3].map((w) => potAfter(2, w))).toEqual([2, 4, 16]);
  });
});
