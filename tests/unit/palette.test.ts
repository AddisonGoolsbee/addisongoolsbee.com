import { describe, expect, it } from "vitest";
import { cssVars, palette, ramps } from "../../src/palette";

describe("palette tokens", () => {
  it("exposes every palette colour as a CSS variable", () => {
    expect(cssVars).toEqual(Object.fromEntries(Object.entries(palette).map(([k, v]) => [`--c-${k}`, v])));
  });

  it("orders every facet ramp from light to dark", () => {
    const light = (hex: string) => [1, 3, 5].reduce((sum, i, n) => sum + parseInt(hex.slice(i, i + 2), 16) * [0.2126, 0.7152, 0.0722][n], 0);
    for (const ramp of Object.values(ramps)) {
      const l = ramp.map(light);
      expect(l).toEqual([...l].sort((a, b) => b - a));
    }
  });
});
