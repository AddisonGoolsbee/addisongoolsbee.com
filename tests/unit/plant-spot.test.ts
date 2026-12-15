import { describe, expect, it } from "vitest";
import { sectionTris, SECTION, tipStart, tipTris } from "../../src/features/plant/mesh";
import { heightAt, leavesAt, setStemRoute, stemAt, type Route } from "../../src/features/plant/model";
import { CORNER_RIGHT, HOME_RIGHT, leftReach, plantSpot, reach, type Box } from "../../src/features/plant/spot";

const BOTTOM = 32;
const desktopCard: Box = { left: 589, top: 146, right: 1355, bottom: 753 };
const phoneCard: Box = { left: 24, top: 75, right: 366, bottom: 601 };
const laptopCard: Box = { left: 524, top: 96, right: 1205, bottom: 695 };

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
  const lo = (vh - BOTTOM - card.bottom) / spot.fit;
  const hi = (vh - BOTTOM - card.top) / spot.fit;
  const beside = vw - spot.right + spot.fit * leftReach(lo, hi, leaves, shown, spot.route) >= card.right;
  const below = shown * spot.fit <= vh - BOTTOM - card.bottom;
  return { ...spot, beside, below };
}

describe("plant spot", () => {
  it("leaves a small plant where it always stood", () => {
    expect(plantSpot(1440, 900, BOTTOM, leavesAt(25), heightAt(25), desktopCard)).toEqual({ right: HOME_RIGHT, fit: 1, route: null });
  });

  it("keeps a grown plant clear of the card on desktop and phone", () => {
    for (const n of [400, 3000, 12_000, 200_000]) {
      for (const least of [undefined, HOME_RIGHT]) {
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
      for (const route of [null, plantSpot(1280, 800, BOTTOM, leavesAt(n), heightAt(n), laptopCard, CORNER_RIGHT).route]) {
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
        for (const least of [CORNER_RIGHT, HOME_RIGHT]) {
          const spot = clearOf(vw, vh, n, card, least);
          expect(spot.beside || spot.below, `${vw} ${n} clear`).toBe(true);
          expect(spot.fit, `${vw} ${n} fit`).toBeGreaterThan(0.5);
          const drawn = drawnX(n, spot.route, (vh - BOTTOM) / spot.fit);
          expect(vw - spot.right + drawn.right * spot.fit, `${vw} ${n} right edge`).toBeLessThanOrEqual(vw - 3);
          expect(vw - spot.right + drawn.left * spot.fit, `${vw} ${n} left edge`).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });

  it("never changes the plant's size by more than a few percent in one clap", () => {
    for (const [vw, vh, card, least] of [
      [1280, 800, laptopCard, CORNER_RIGHT],
      [1440, 900, desktopCard, HOME_RIGHT],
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
    for (const least of [undefined, HOME_RIGHT]) {
      const small = plantSpot(1440, 900, BOTTOM, leavesAt(3000), heightAt(3000), desktopCard, least);
      expect(small.fit).toBeGreaterThan(0.8);
      expect(small.route).not.toBeNull();
      const tall = plantSpot(1440, 900, BOTTOM, leavesAt(100_000), heightAt(100_000), desktopCard, least);
      expect(tall.fit).toBeGreaterThan(0.95);
    }
    expect(plantSpot(2200, 900, BOTTOM, leavesAt(3000), heightAt(3000), desktopCard)).toMatchObject({ right: HOME_RIGHT, fit: 1, route: null });
  });

  it("never slides under the backstage corner when it is on the page", () => {
    expect(plantSpot(1440, 900, BOTTOM, leavesAt(3000), heightAt(3000), desktopCard, HOME_RIGHT).right).toBe(HOME_RIGHT);
  });

  it("bends the stem smoothly onto the edge line and back", () => {
    const route = plantSpot(1440, 900, BOTTOM, leavesAt(10_000), heightAt(10_000), desktopCard, HOME_RIGHT).route!;
    expect(stemAt(0, route)[0]).toBeCloseTo(0);
    expect(stemAt((route.full + route.back) / 2, route)[0]).toBeCloseTo(route.x);
    expect(stemAt(route.end + 10, route)[0]).toBeCloseTo(stemAt(route.end + 10, null)[0]);
    for (let y = 1; y < route.end; y += 5) expect(Math.abs(stemAt(y, route)[0] - stemAt(y - 1, route)[0])).toBeLessThan(3);
  });
});
