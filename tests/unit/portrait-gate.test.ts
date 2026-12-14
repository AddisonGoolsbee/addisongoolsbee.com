import { describe, expect, it } from "vitest";
import { connectPortrait, highFivePortrait, keepWreck, portraitBurst, portraitPrepared, resetPortrait, takeWreck } from "../../src/features/portrait/bus";

describe("high five portrait gate", () => {
  it("prepares on the third press, bursts on the tenth, and forwards every other press as a blast", () => {
    const blasts: number[] = [];
    let at = 0;
    connectPortrait({ beginSwap: () => ({ finish: async () => {} }), nudge: () => {}, blast: () => blasts.push(at) });
    const states: [boolean, boolean, boolean][] = [];
    for (let i = 1; i <= 11; i++) {
      at = i;
      const revealed = highFivePortrait();
      states.push([portraitPrepared(), portraitBurst(), revealed]);
    }
    expect(states.map(([prepared]) => prepared)).toEqual([false, false, true, true, true, true, true, true, true, true, true]);
    expect(states.map(([, burst]) => burst)).toEqual([false, false, false, false, false, false, false, false, false, true, true]);
    expect(states.map(([, , revealed]) => revealed).indexOf(true)).toBe(9);
    expect(states.filter(([, , revealed]) => revealed)).toHaveLength(1);
    expect(blasts).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 11]);
  });

  it("ten more presses after the burst put the photo back, and ten after that burst it again", () => {
    resetPortrait();
    const blasts: number[] = [];
    let at = 0;
    connectPortrait({ beginSwap: () => ({ finish: async () => {} }), nudge: () => {}, blast: () => blasts.push(at) });
    for (at = 1; at <= 19; at++) highFivePortrait();
    expect([portraitPrepared(), portraitBurst()]).toEqual([true, true]);
    at = 20;
    highFivePortrait();
    expect([portraitPrepared(), portraitBurst()]).toEqual([false, false]);
    expect(blasts).not.toContain(20);
    for (let i = 21; i <= 30; i++) highFivePortrait();
    expect([portraitPrepared(), portraitBurst()]).toEqual([true, true]);
  });

  it("keeps a broken face across a remount and lets go of it only on a reset", () => {
    const wreck = { blasts: 2, gone: new Uint8Array([1, 0, 2]), x: new Float32Array(3), y: new Float32Array(3) };
    keepWreck(wreck);
    expect(takeWreck()).toBe(wreck);
    expect(takeWreck()).toBe(null);
    keepWreck(wreck);
    resetPortrait();
    expect(takeWreck()).toBe(null);
  });
});
