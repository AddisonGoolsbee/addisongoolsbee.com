import { describe, expect, it } from "vitest";
import { POT } from "../../src/features/plant/mesh";
import { heightAt, leavesAt } from "../../src/features/plant/model";
import { plantBoxes, plantSpot } from "../../src/features/plant/spot";
import { HOME_HEAD } from "../../src/features/portrait/head";
import { cardBox, capsuleToBox, capsuleToCircle, clearance, headCircle, layout, MOON_CLEAR, portraitBox, screenClearance, toyCapsules } from "../../src/features/space/layout";

export const SIZES = [
  [1280, 800], [1366, 768], [1440, 900], [1512, 982], [1536, 864], [1680, 1050], [1728, 1117], [1920, 1080], [2560, 1440],
  [1024, 768], [1180, 820], [820, 1180], [768, 1024], [430, 932], [390, 844], [375, 667], [360, 800],
] as const;

const room = (w: number, h: number, claps: number) => {
  const card = cardBox(w, h, portraitBox(w, h));
  const ground = POT.depth + 6;
  const spot = plantSpot(w, h, ground, leavesAt(claps), heightAt(claps), card);
  return { plant: plantBoxes(w, h, leavesAt(claps), heightAt(claps), spot), card };
};

describe("home planets layout", () => {
  it.each(SIZES)("rests the moon and its moonlet up and to the right of the head, clear of the card and on screen at %ix%i", (w, h) => {
    const face = portraitBox(w, h);
    const head = headCircle(face, HOME_HEAD);
    const { moon } = layout(w, h, false);
    const shape = toyCapsules("moon", moon);
    expect(moon.x).toBeGreaterThan(head.x);
    expect(moon.y).toBeLessThan(head.y);
    expect(clearance(shape, (c) => capsuleToCircle(c, head))).toBeGreaterThanOrEqual(MOON_CLEAR - 0.01);
    expect(clearance(shape, (c) => capsuleToBox(c, cardBox(w, h, face)))).toBeGreaterThanOrEqual(MOON_CLEAR);
    expect(screenClearance(shape, w, h)).toBeGreaterThanOrEqual(MOON_CLEAR);
  });

  for (const claps of [25, 1000])
    it.each(SIZES)(`keeps the moon, ring and berry clear of a ${claps} clap Clappy Plant at %ix%i`, (w, h) => {
      const face = portraitBox(w, h);
      const head = headCircle(face, HOME_HEAD);
      const scene = room(w, h, claps);
      expect(scene.plant.length).toBeGreaterThan(1);
      const homes = layout(w, h, false, 1, scene);
      const plain = layout(w, h, false);
      for (const id of ["moon", "ring", "berry"] as const) {
        const shape = toyCapsules(id, homes[id]);
        for (const box of scene.plant) expect(clearance(shape, (c) => capsuleToBox(c, box)), id).toBeGreaterThanOrEqual(MOON_CLEAR);
        expect(screenClearance(shape, w, h), id).toBeGreaterThanOrEqual(id === "moon" ? MOON_CLEAR : Math.min(MOON_CLEAR, screenClearance(toyCapsules(id, plain[id]), w, h)));
      }
      const moon = toyCapsules("moon", homes.moon);
      expect(clearance(moon, (c) => capsuleToCircle(c, head))).toBeGreaterThanOrEqual(MOON_CLEAR - 0.01);
      expect(homes.moon.y).toBeLessThan(head.y);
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

if (process.env.PRINT_HOMES)
  it("prints", () => {
    for (const [w, h] of SIZES)
      for (const claps of [0, 25, 1000]) {
        const homes = layout(w, h, false, 1, claps ? room(w, h, claps) : null);
        console.log(w, h, claps, JSON.stringify(Object.fromEntries(Object.entries(homes).map(([k, v]) => [k, [Math.round(v.x), Math.round(v.y), Math.round(v.r)]]))));
      }
  });
