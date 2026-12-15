import { describe, expect, it } from "vitest";
import { layout, portraitBox } from "../../src/features/space/layout";

describe("home planets layout", () => {
  it("puts the moon at the top left of the portrait on desktop and phone", () => {
    for (const [w, h] of [
      [1440, 900],
      [1280, 800],
      [390, 844],
    ]) {
      const face = portraitBox(w, h);
      const { moon } = layout(w, h, false);
      expect(moon.x - face.left).toBeCloseTo(face.width * 0.31);
      expect(moon.y - face.top).toBeCloseTo(face.height * 0.075);
      expect(moon.y).toBeLessThan(face.top + face.height / 4);
    }
  });

  it("matches the portrait image box the page draws", () => {
    expect(portraitBox(1440, 900)).toMatchObject({ top: 94 });
    const phone = portraitBox(390, 844);
    expect(Math.round(phone.left)).toBe(60);
    expect(Math.round(phone.top)).toBe(615);
    expect(Math.round(phone.width)).toBe(271);
  });
});
