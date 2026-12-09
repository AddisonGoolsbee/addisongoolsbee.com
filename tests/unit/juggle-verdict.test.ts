import { describe, expect, it } from "vitest";
import type { Miss } from "../../src/worlds/arcade/games/juggle/engine";
import { missText, plural, timingBar } from "../../src/worlds/arcade/games/juggle/verdict";

const window = { early: 0.2, late: 0.25, perfect: 0.06 };
const miss = (over: Partial<Miss>): Miss => ({ hand: 0, early: null, late: null, window, ...over });

describe("juggle verdict", () => {
  it("counts in words that agree with the number", () => {
    expect(plural(1, "catch", "catches")).toBe("1 catch");
    expect(plural(0, "catch", "catches")).toBe("0 catches");
    expect(plural(2, "ball", "balls")).toBe("2 balls");
  });

  it("names the hand that missed and how early or late", () => {
    expect(missText(miss({ early: 0.314 }))).toBe("Left hand grabbed 0.31 s early");
    expect(missText(miss({ hand: 1, late: 0.4 }))).toBe("Right hand pressed 0.40 s late");
    expect(missText(miss({ hand: 1 }))).toBe("Right hand never reached for it");
  });

  it("places the press against the catch window on a bar centred on the landing", () => {
    const early = timingBar(miss({ early: 0.45 }));
    expect(early.landing).toBe(0.5);
    expect(early.press!).toBeLessThan(early.windowFrom);
    expect(early.windowFrom).toBeLessThan(0.5);
    expect(early.windowTo).toBeGreaterThan(0.5);
    const late = timingBar(miss({ late: 0.3 }));
    expect(late.press!).toBeGreaterThan(late.windowTo);
    expect(late.press!).toBeLessThanOrEqual(1);
    expect(timingBar(miss({})).press).toBeNull();
    expect(timingBar(miss({ early: 3 })).press!).toBeGreaterThanOrEqual(0);
  });
});
