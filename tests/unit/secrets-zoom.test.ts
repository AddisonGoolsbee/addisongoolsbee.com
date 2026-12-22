// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { sizeFor, zoomOf } from "../../src/secrets/spots/zoom";

describe("page zoom", () => {
  it("reads browser zoom from both window dimensions, so a docked panel alone doesn't count", () => {
    expect(zoomOf({ w: 1440, h: 900 }, { w: 1440, h: 820 })).toBeCloseTo(1);
    expect(zoomOf({ w: 1440, h: 900 }, { w: 720, h: 410 })).toBeCloseTo(2);
    expect(zoomOf({ w: 1440, h: 900 }, { w: 2880, h: 1640 })).toBeCloseTo(0.55, 1);
    expect(sizeFor(zoomOf({ w: 1440, h: 900 }, { w: 700, h: 820 }))).toBeNull();
    expect(zoomOf({ w: 0, h: 0 }, { w: 1440, h: 820 })).toBe(1);
  });

  it("calls 200 percent big and 50 percent small, nothing in between", () => {
    expect(sizeFor(2)).toBe("big");
    expect(sizeFor(0.55)).toBe("small");
    expect(sizeFor(1.5)).toBeNull();
    expect(sizeFor(0.67)).toBeNull();
  });
});
