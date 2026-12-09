import { describe, expect, it } from "vitest";
import { edgeTurn } from "../../src/worlds/moon/input";

describe("edge turning", () => {
  it("does nothing in the middle 76% of the window", () => {
    expect(edgeTurn(500, 1000)).toBe(0);
    expect(edgeTurn(121, 1000)).toBe(0);
    expect(edgeTurn(879, 1000)).toBe(0);
  });

  it("turns toward the edge the cursor is in, faster nearer the edge", () => {
    expect(edgeTurn(110, 1000)).toBeLessThan(0);
    expect(edgeTurn(890, 1000)).toBeGreaterThan(0);
    expect(edgeTurn(10, 1000)).toBeLessThan(edgeTurn(100, 1000));
    expect(edgeTurn(995, 1000)).toBeGreaterThan(edgeTurn(900, 1000));
    expect(edgeTurn(0, 1000)).toBe(-1);
    expect(edgeTurn(1000, 1000)).toBe(1);
  });
});
