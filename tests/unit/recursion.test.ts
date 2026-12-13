import { describe, expect, it } from "vitest";
import { copyOffset, copyStep, type StackFrame } from "../../src/utils/recursion";

const frames: Record<string, StackFrame> = {
  laptop: { step: copyStep(1280), bottom: 804, height: 720, screen: 800 },
  wide: { step: copyStep(2560), bottom: 1084, height: 972, screen: 1080 },
  phone: { step: copyStep(390), bottom: 848, height: 232, screen: 844 },
};

const bottomOf = (i: number, f: StackFrame) => f.bottom + copyOffset(i, f).y;
const topOf = (i: number, f: StackFrame) => bottomOf(i, f) - f.height;

describe.each(Object.entries(frames))("the stack on a %s", (_, f) => {
  it("keeps a full step between copies all the way to a hundred", () => {
    for (let i = 1; i <= 100; i++) expect(copyOffset(i, f).x - copyOffset(i - 1, f).x).toBe(f.step);
  });

  it("climbs a full step per copy until a bottom reaches the top of the screen", () => {
    for (let i = 1; i * f.step <= f.bottom; i++) expect(bottomOf(i - 1, f) - bottomOf(i, f)).toBe(f.step);
  });

  it("only starts again once a copy's bottom has reached the top of the screen", () => {
    for (let i = 1; i <= 100; i++) {
      if (copyOffset(i, f).y > copyOffset(i - 1, f).y) {
        expect(bottomOf(i - 1, f)).toBeLessThanOrEqual(f.step);
        expect(topOf(i, f)).toBeGreaterThan(f.screen - f.step);
        expect(topOf(i, f)).toBeLessThanOrEqual(f.screen);
      }
    }
  });

  it("starts again from the bottom with the top of the portrait, continuing the climb without a seam", () => {
    for (let i = 1; i <= 100; i++) {
      if (copyOffset(i, f).y <= copyOffset(i - 1, f).y) continue;
      const left = f.step - (bottomOf(i - 1, f) - 0);
      expect(f.screen - topOf(i, f)).toBe(left);
    }
  });

  it("wraps at least once by a hundred on every screen", () => {
    const wraps = Array.from({ length: 100 }, (_, k) => k + 1).filter((i) => copyOffset(i, f).y > copyOffset(i - 1, f).y);
    expect(wraps.length).toBeGreaterThan(0);
  });
});

it("the front copy never moves", () => {
  for (const f of Object.values(frames)) expect(copyOffset(0, f)).toEqual({ x: 0, y: 0 });
});
