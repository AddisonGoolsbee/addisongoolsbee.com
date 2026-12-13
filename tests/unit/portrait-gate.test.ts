import { describe, expect, it } from "vitest";
import { connectPortrait, highFivePortrait, portraitBurst, portraitPrepared } from "../../src/features/portrait/bus";

describe("high five portrait gate", () => {
  it("prepares on the third press, bursts on the tenth, and forwards every other press as a fling", () => {
    const flings: number[] = [];
    connectPortrait({ beginSwap: () => ({ finish: async () => {} }), nudge: () => {}, fling: (x) => flings.push(x) });
    const states: [boolean, boolean, boolean][] = [];
    for (let i = 1; i <= 11; i++) {
      const revealed = highFivePortrait(i, 0);
      states.push([portraitPrepared(), portraitBurst(), revealed]);
    }
    expect(states.map(([prepared]) => prepared)).toEqual([false, false, true, true, true, true, true, true, true, true, true]);
    expect(states.map(([, burst]) => burst)).toEqual([false, false, false, false, false, false, false, false, false, true, true]);
    expect(states.map(([, , revealed]) => revealed).indexOf(true)).toBe(9);
    expect(states.filter(([, , revealed]) => revealed)).toHaveLength(1);
    expect(flings).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 11]);
  });
});
