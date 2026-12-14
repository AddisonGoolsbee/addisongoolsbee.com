import { describe, expect, it } from "vitest";
import { highFivePortrait, keepWreck, portraitBurst, portraitPrepared, resetPortrait, takeWreck } from "../../src/features/portrait/bus";

describe("high five portrait gate", () => {
  it("prepares on the third press, bursts on the tenth, and stays burst for good", () => {
    resetPortrait();
    const states: [boolean, boolean, boolean][] = [];
    for (let i = 1; i <= 40; i++) {
      const revealed = highFivePortrait();
      states.push([portraitPrepared(), portraitBurst(), revealed]);
    }
    expect(states.map(([prepared]) => prepared).indexOf(true)).toBe(2);
    expect(states.slice(2).every(([prepared]) => prepared)).toBe(true);
    expect(states.map(([, burst]) => burst).indexOf(true)).toBe(9);
    expect(states.slice(9).every(([, burst]) => burst)).toBe(true);
    expect(states.flatMap(([, , revealed], i) => (revealed ? [i + 1] : []))).toEqual([10]);
  });

  it("keeps a broken face across a remount and lets go of it only on a reset", () => {
    const wreck = { gone: new Uint8Array([1, 0, 2]), x: new Float32Array(3), y: new Float32Array(3) };
    keepWreck(wreck);
    expect(takeWreck()).toBe(wreck);
    expect(takeWreck()).toBe(null);
    keepWreck(wreck);
    resetPortrait();
    expect(takeWreck()).toBe(null);
  });
});
