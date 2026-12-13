import { describe, expect, it } from "vitest";
import { connectPortrait, highFivePortrait, portraitBurst, portraitPrepared, resetPortrait } from "../../src/features/portrait/bus";

describe("high five portrait gate", () => {
  it("prepares on the third press, bursts on the tenth, and forwards every other press as a fling", () => {
    const flings: number[] = [];
    connectPortrait({ beginSwap: () => ({ finish: async () => {} }), nudge: () => {}, fling: (x) => flings.push(x) });
    const states: [boolean, unknown][] = [];
    for (let i = 1; i <= 11; i++) {
      highFivePortrait(i, 0);
      states.push([portraitPrepared(), portraitBurst()]);
    }
    expect(states.map(([prepared]) => prepared)).toEqual([false, false, true, true, true, true, true, true, true, true, true]);
    expect(states.slice(0, 9).every(([, burst]) => burst === null)).toBe(true);
    expect(states[9][1]).toEqual({ x: 10, y: 0 });
    expect(states[10][1]).toEqual({ x: 10, y: 0 });
    expect(flings).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 11]);
  });

  it("ten more presses after the burst put the photo back, and ten after that burst it again", () => {
    resetPortrait();
    const flings: number[] = [];
    connectPortrait({ beginSwap: () => ({ finish: async () => {} }), nudge: () => {}, fling: (x) => flings.push(x) });
    for (let i = 1; i <= 19; i++) highFivePortrait(i, 0);
    expect([portraitPrepared(), portraitBurst()]).toEqual([true, { x: 10, y: 0 }]);
    highFivePortrait(20, 0);
    expect([portraitPrepared(), portraitBurst()]).toEqual([false, null]);
    expect(flings).not.toContain(20);
    for (let i = 21; i <= 30; i++) highFivePortrait(i, 0);
    expect([portraitPrepared(), portraitBurst()]).toEqual([true, { x: 30, y: 0 }]);
  });
});
