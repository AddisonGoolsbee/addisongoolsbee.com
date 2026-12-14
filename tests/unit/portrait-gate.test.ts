import { describe, expect, it } from "vitest";
import { connectPortrait, highFivePortrait, portraitBurst, portraitPrepared, resetPortrait } from "../../src/features/portrait/bus";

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

  it("pulses the face on every press after the tenth", () => {
    resetPortrait();
    let pulses = 0;
    const at: number[] = [];
    const off = connectPortrait({ beginSwap: () => ({ finish: async () => {} }), nudge: () => {}, pulse: () => void pulses++ });
    for (let i = 1; i <= 25; i++) {
      const before = pulses;
      highFivePortrait();
      if (pulses > before) at.push(i);
    }
    off();
    highFivePortrait();
    expect(at).toEqual(Array.from({ length: 15 }, (_, k) => k + 11));
    expect(pulses).toBe(15);
  });
});
