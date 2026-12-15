import { describe, expect, it } from "vitest";
import { sectionTris, SECTION, tipStart, tipTris } from "../../src/features/plant/mesh";
import { heightAt, leavesAt, setStemRoute, stemAt, type Route } from "../../src/features/plant/model";
import { POT } from "../../src/features/plant/mesh";
import { leftReach, plantSpot, potRight, reach, type Box } from "../../src/features/plant/spot";

const BOTTOM = 32;
const desktopCard: Box = { left: 589, top: 146, right: 1355, bottom: 753 };
const phoneCard: Box = { left: 24, top: 75, right: 366, bottom: 601 };
const laptopCard: Box = { left: 524, top: 96, right: 1205, bottom: 695 };
const CORNER = 64;
const SCREENS: [number, number, Box][] = [
  [1280, 800, { left: 524, top: 100, right: 1205, bottom: 700 }],
  [1366, 768, { left: 521, top: 96, right: 1282, bottom: 672 }],
  [1440, 900, { left: 589, top: 146, right: 1356, bottom: 754 }],
  [1512, 982, { left: 641, top: 187, right: 1409, bottom: 795 }],
  [1536, 864, { left: 630, top: 128, right: 1398, bottom: 736 }],
  [1680, 1050, { left: 703, top: 201, right: 1567, bottom: 849 }],
  [1728, 1117, { left: 739, top: 235, right: 1603, bottom: 882 }],
  [1920, 1080, { left: 835, top: 216, right: 1699, bottom: 864 }],
  [2560, 1440, { left: 1258, top: 396, right: 2122, bottom: 1044 }],
  [1024, 768, { left: 444, top: 96, right: 967, bottom: 672 }],
  [1180, 820, { left: 499, top: 102, right: 1113, bottom: 718 }],
  [820, 1180, { left: 362, top: 219, right: 775, bottom: 961 }],
  [768, 1024, { left: 339, top: 128, right: 726, bottom: 896 }],
  [430, 932, { left: 24, top: 75, right: 406, bottom: 665 }],
  [390, 844, { left: 24, top: 75, right: 366, bottom: 601 }],
  [375, 667, { left: 24, top: 75, right: 351, bottom: 433 }],
  [360, 800, { left: 24, top: 75, right: 336, bottom: 575 }],
];

function drawnX(n: number, route: Route | null, upTo = Infinity) {
  setStemRoute(route);
  const h = heightAt(n);
  const cut = tipStart(h);
  const parts = [tipTris(cut, leavesAt(n), h, new Map())];
  for (let j = 0; j * SECTION < cut; j++) parts.push(sectionTris(j, cut, leavesAt(n), h));
  let left = Infinity;
  let right = -Infinity;
  for (const t of parts)
    for (let i = 0; i < t.p.length; i += 3) {
      if (t.p[i + 1] > upTo) continue;
      left = Math.min(left, t.p[i]);
      right = Math.max(right, t.p[i]);
    }
  setStemRoute(null);
  return { left, right };
}

function clearOf(vw: number, vh: number, n: number, card: Box, least?: number) {
  const shown = heightAt(n);
  const leaves = leavesAt(n);
  const spot = plantSpot(vw, vh, BOTTOM, leaves, shown, card, least);
  const lo = (vh - spot.bottom - card.bottom) / spot.fit;
  const hi = (vh - spot.bottom - card.top) / spot.fit;
  const beside = vw - spot.right + spot.fit * leftReach(lo, hi, leaves, shown, spot.route) >= card.right;
  const below = shown * spot.fit <= vh - spot.bottom - card.bottom;
  return { ...spot, beside, below };
}

describe("plant spot", () => {
  it("sets a new sprout's pot in the corner, or beside the corner entrance", () => {
    expect(plantSpot(1440, 900, BOTTOM, leavesAt(25), heightAt(25), desktopCard)).toEqual({ right: potRight(0, 1), bottom: BOTTOM, fit: 1, route: null });
    expect(plantSpot(1440, 900, BOTTOM, leavesAt(25), heightAt(25), desktopCard, CORNER)).toEqual({ right: potRight(CORNER, 1), bottom: BOTTOM, fit: 1, route: null });
  });

  it("keeps the pot within a few pixels of the corner on every screen while the plant stays clear of the card and on screen", () => {
    for (const [vw, vh, card] of SCREENS)
      for (const n of [25, 100, 400, 1000, 5000, 20_000])
        for (const corner of [0, CORNER]) {
          const at = `${vw}x${vh} ${n} corner ${corner}`;
          const spot = clearOf(vw, vh, n, card, corner);
          expect(spot.fit, at).toBeGreaterThan(0.15);
          expect(spot.right - POT.rim * spot.fit - corner, `${at} right`).toBeCloseTo(6);
          expect(spot.bottom - POT.depth * spot.fit, `${at} bottom`).toBeCloseTo(BOTTOM - POT.depth);
          expect(spot.beside || spot.below, `${at} clear of the card`).toBe(true);
          const shown = heightAt(n);
          if (shown > vh - spot.bottom) continue;
          const drawn = drawnX(n, spot.route);
          expect(vw - spot.right + drawn.right * spot.fit, `${at} right edge`).toBeLessThanOrEqual(vw - 3);
        }
  });

  it("keeps a grown plant clear of the card on desktop and phone", () => {
    for (const n of [400, 3000, 12_000, 200_000]) {
      for (const least of [undefined, CORNER]) {
        const desk = clearOf(1440, 900, n, desktopCard, least);
        expect(desk.beside || desk.below, `desktop ${n}`).toBe(true);
      }
      const phone = clearOf(390, 844, n, phoneCard);
      expect(phone.beside || phone.below, `phone ${n}`).toBe(true);
      expect(phone.fit).toBeGreaterThan(0);
    }
  });

  it("bounds how far right the drawn plant reaches, with and without a bent stem", () => {
    for (const n of [32, 100, 400, 3000, 12_000, 60_000]) {
      const shown = heightAt(n);
      for (const route of [null, plantSpot(1280, 800, BOTTOM, leavesAt(n), heightAt(n), laptopCard).route]) {
        expect(drawnX(n, route).right, `${n}`).toBeLessThanOrEqual(reach(0, shown, leavesAt(n), shown, route).right);
      }
    }
  });

  it("keeps the whole plant on screen and clear of the card on a laptop and a phone", () => {
    for (const [vw, vh, card] of [
      [1280, 800, laptopCard],
      [390, 844, phoneCard],
    ] as const) {
      for (const n of [25, 32, 60, 100, 250, 1000]) {
        for (const least of [0, CORNER]) {
          const spot = clearOf(vw, vh, n, card, least);
          expect(spot.beside || spot.below, `${vw} ${n} clear`).toBe(true);
          expect(spot.fit, `${vw} ${n} fit`).toBeGreaterThan(0.5);
          const drawn = drawnX(n, spot.route, (vh - spot.bottom) / spot.fit);
          expect(vw - spot.right + drawn.right * spot.fit, `${vw} ${n} right edge`).toBeLessThanOrEqual(vw - 3);
          expect(vw - spot.right + drawn.left * spot.fit, `${vw} ${n} left edge`).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });

  it("never changes the plant's size by more than a few percent in one clap", () => {
    for (const [vw, vh, card, least] of [
      [1280, 800, laptopCard, 0],
      [1440, 900, desktopCard, CORNER],
    ] as const) {
      let prev = plantSpot(vw, vh, BOTTOM, leavesAt(25), heightAt(25), card, least);
      for (let n = 26; n <= 12_000; n++) {
        const spot = plantSpot(vw, vh, BOTTOM, leavesAt(n), heightAt(n), card, least, prev);
        expect(Math.abs(spot.fit - prev.fit) / prev.fit, `${vw} at ${n}`).toBeLessThan(0.05);
        prev = spot;
      }
      expect(prev.fit, `${vw} grows back to full size once it climbs`).toBe(1);
    }
  });

  it("routes the stem up the right edge on a laptop instead of shrinking it", () => {
    for (const least of [undefined, CORNER]) {
      const small = plantSpot(1440, 900, BOTTOM, leavesAt(3000), heightAt(3000), desktopCard, least);
      expect(small.fit).toBeGreaterThan(0.8);
      expect(small.route).not.toBeNull();
      const tall = plantSpot(1440, 900, BOTTOM, leavesAt(100_000), heightAt(100_000), desktopCard, least);
      expect(tall.fit).toBeGreaterThan(0.95);
    }
    expect(plantSpot(2200, 900, BOTTOM, leavesAt(3000), heightAt(3000), desktopCard)).toMatchObject({ right: potRight(0, 1), fit: 1 });
  });

  it("never slides under the backstage corner when it is on the page", () => {
    const spot = plantSpot(1440, 900, BOTTOM, leavesAt(3000), heightAt(3000), desktopCard, CORNER);
    expect(spot.right).toBe(potRight(CORNER, spot.fit));
  });

  it("bends the stem smoothly onto the edge line and back", () => {
    const route = plantSpot(1440, 900, BOTTOM, leavesAt(10_000), heightAt(10_000), desktopCard, CORNER).route!;
    expect(stemAt(0, route)[0]).toBeCloseTo(0);
    expect(stemAt((route.full + route.back) / 2, route)[0]).toBeCloseTo(route.x);
    expect(stemAt(route.end + 10, route)[0]).toBeCloseTo(stemAt(route.end + 10, null)[0]);
    for (let y = 1; y < route.end; y += 5) expect(Math.abs(stemAt(y, route)[0] - stemAt(y - 1, route)[0])).toBeLessThan(3);
  });
});
