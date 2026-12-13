import { describe, expect, it } from "vitest";
import { fan, MAX_SPIN, tip, upright, wind } from "../../src/features/logo/windup";

describe("logo wind up", () => {
  it("does nothing for the first five seconds, then spins faster and faster, sparks, rattles and lets go", () => {
    expect(wind(4.9, false)).toEqual({ spin: 0, sparks: 0, rattle: 0, lift: false });
    const spins = [5, 7, 9, 11, 12.9].map((t) => wind(t, false).spin);
    for (let i = 1; i < spins.length; i++) expect(spins[i]).toBeGreaterThan(spins[i - 1]);
    expect(wind(8.9, false).sparks).toBe(0);
    expect(wind(9.5, false).sparks).toBeGreaterThan(0);
    expect(wind(10.9, false).rattle).toBe(0);
    expect(wind(12, false).rattle).toBeGreaterThan(0);
    expect(wind(12.9, false).lift).toBe(false);
    expect(wind(13, false).lift).toBe(true);
    expect(wind(60, false).spin).toBe(MAX_SPIN);
  });

  it("winds up sooner once it has already come loose", () => {
    expect(wind(2.5, true).spin).toBeGreaterThan(0);
    expect(wind(10, true).lift).toBe(true);
  });

  it("comes to rest upright, the next full turn ahead", () => {
    expect(upright(0.1)).toBeCloseTo(Math.PI * 2);
    expect(upright(Math.PI * 2)).toBeCloseTo(Math.PI * 2);
    expect(upright(7)).toBeCloseTo(Math.PI * 4);
  });

  it("turns the tips with the star", () => {
    const a = tip(3, 0, 32);
    const b = tip(3, Math.PI / 2, 32);
    expect(Math.hypot(a.x, a.y)).toBeCloseTo(Math.hypot(b.x, b.y));
    expect(b.x).toBeCloseTo(-a.y);
    expect(b.y).toBeCloseTo(a.x);
  });

  it("throws one star at the page and fans five out around that line", () => {
    const [one] = fan(1, { x: 30, y: 30 }, 1280, 800);
    expect(one).toBeGreaterThan(0);
    expect(one).toBeLessThan(Math.PI / 2);
    const five = fan(5, { x: 30, y: 30 }, 1280, 800);
    expect(five).toHaveLength(5);
    expect(five[2]).toBeCloseTo(one);
  });
});
