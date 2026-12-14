import { describe, expect, it } from "vitest";
import { CALM, createCalm, rippleHeight, surface } from "../../src/features/neighbor/house/calm";

const settle = (calm: ReturnType<typeof createCalm>, from: number, seconds: number) => {
  let t = from;
  for (let i = 0; i < seconds * 60; i++) calm.step(1 / 60, (t += 1 / 60));
  return t;
};

describe("neighbor house calm", () => {
  it("starts still", () => {
    const calm = createCalm();
    expect(calm.level).toBe(0);
    expect(calm.calm).toBe(true);
    expect(Math.abs(surface(calm.ripples, 0, 0, 3, calm.level))).toBeLessThan(0.005);
  });

  it("a clap disturbs the water and peace comes back", () => {
    const calm = createCalm();
    calm.clap(1, 0, 0);
    expect(calm.level).toBeGreaterThan(0.3);
    expect(calm.calm).toBe(false);
    expect(calm.ripples).toHaveLength(1);
    const t = settle(calm, 1, 6.5);
    expect(calm.calm).toBe(true);
    expect(calm.ripples).toHaveLength(0);
    expect(Math.abs(surface(calm.ripples, 0.4, 0.2, t, calm.level))).toBeLessThan(0.005);
  });

  it("many claps stay bounded", () => {
    const calm = createCalm();
    let t = 0;
    for (let i = 0; i < 100; i++) {
      calm.clap(t, 0, 0);
      t = settle(calm, t, 1 / 7);
    }
    expect(calm.level).toBeLessThanOrEqual(1);
    expect(calm.ripples.length).toBeLessThanOrEqual(CALM.slots);
    expect(calm.claps).toBe(100);
  });

  it("a ripple travels outward and fades", () => {
    const r = { x: 0, z: 0, t: 0, amp: 0.05 };
    const at = (d: number, t: number) => Math.abs(rippleHeight(r, d, 0, t));
    expect(at(CALM.speed * 1, 1)).toBeGreaterThan(at(0, 1));
    expect(at(CALM.speed * 4, 4)).toBeLessThan(at(CALM.speed * 1, 1));
    expect(rippleHeight(r, 1, 0, CALM.life + 0.1)).toBe(0);
  });
});
