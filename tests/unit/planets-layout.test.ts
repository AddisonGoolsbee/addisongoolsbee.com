import { describe, expect, it } from "vitest";
import { HOME_HEAD } from "../../src/features/portrait/head";
import { boxClearance, cardBox, circleClearance, headCircle, layout, MOON_CLEAR, moonShape, plantBox, portraitBox, screenClearance } from "../../src/features/space/layout";

const SIZES = [
  [1280, 800], [1366, 768], [1440, 900], [1512, 982], [1536, 864], [1680, 1050], [1728, 1117], [1920, 1080], [2560, 1440],
  [1024, 768], [1180, 820], [820, 1180], [768, 1024], [430, 932], [390, 844], [375, 667], [360, 800],
] as const;

describe("home planets layout", () => {
  it.each(SIZES)("rests the moon and its moonlet up and to the right of the head, clear of the card and on screen at %ix%i", (w, h) => {
    const face = portraitBox(w, h);
    const head = headCircle(face, HOME_HEAD);
    const { moon } = layout(w, h, false);
    const shape = moonShape(moon);
    expect(moon.x).toBeGreaterThan(head.x);
    expect(moon.y).toBeLessThan(head.y);
    expect(circleClearance(shape, head)).toBeGreaterThanOrEqual(MOON_CLEAR - 0.01);
    expect(boxClearance(shape, cardBox(w, h, face))).toBeGreaterThanOrEqual(MOON_CLEAR);
    expect(screenClearance(shape, w, h)).toBeGreaterThanOrEqual(MOON_CLEAR);
  });

  it.each(SIZES)("keeps the moon out of the Clappy Plant's strip once it has grown at %ix%i", (w, h) => {
    const face = portraitBox(w, h);
    const head = headCircle(face, HOME_HEAD);
    const { moon } = layout(w, h, false, 1, true);
    const shape = moonShape(moon);
    expect(moon.y).toBeLessThan(head.y);
    expect(circleClearance(shape, head)).toBeGreaterThanOrEqual(MOON_CLEAR - 0.01);
    expect(boxClearance(shape, cardBox(w, h, face))).toBeGreaterThanOrEqual(MOON_CLEAR);
    expect(boxClearance(shape, plantBox(w, h))).toBeGreaterThanOrEqual(MOON_CLEAR);
    expect(screenClearance(shape, w, h)).toBeGreaterThanOrEqual(MOON_CLEAR);
    if (w >= 640) expect(moon).toEqual(layout(w, h, false).moon);
  });

  it("sits at the head's top right on desktop and drops toward the ear on phones, where the card sits above the head", () => {
    const angle = (w: number, h: number) => {
      const head = headCircle(portraitBox(w, h), HOME_HEAD);
      const { moon } = layout(w, h, false);
      return (Math.atan2(head.y - moon.y, moon.x - head.x) * 180) / Math.PI;
    };
    expect(angle(1920, 1080)).toBeCloseTo(45, 0);
    expect(angle(390, 844)).toBeLessThan(35);
  });

  it("matches the portrait image box the page draws", () => {
    expect(portraitBox(1440, 900)).toMatchObject({ top: 94 });
    const phone = portraitBox(390, 844);
    expect(Math.round(phone.left)).toBe(60);
    expect(Math.round(phone.top)).toBe(615);
    expect(Math.round(phone.width)).toBe(271);
  });
});
