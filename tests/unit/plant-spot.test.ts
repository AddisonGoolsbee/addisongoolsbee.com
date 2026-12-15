import { describe, expect, it } from "vitest";
import { heightAt, leavesAt, stemAt } from "../../src/features/plant/model";
import { HOME_RIGHT, leftReach, plantSpot, type Box } from "../../src/features/plant/spot";

const BOTTOM = 32;
const desktopCard: Box = { left: 589, top: 146, right: 1355, bottom: 753 };
const phoneCard: Box = { left: 24, top: 75, right: 366, bottom: 601 };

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

  it("routes the stem up the right edge on a laptop instead of shrinking it", () => {
    for (const least of [undefined, HOME_RIGHT]) {
      const small = plantSpot(1440, 900, BOTTOM, leavesAt(3000), heightAt(3000), desktopCard, least);
      expect(small.fit).toBe(1);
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
