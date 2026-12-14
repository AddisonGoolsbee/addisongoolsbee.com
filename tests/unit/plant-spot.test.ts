import { describe, expect, it } from "vitest";
import { heightAt, leavesAt } from "../../src/features/plant/model";
import { HOME_RIGHT, leftReach, plantSpot, type Box } from "../../src/features/plant/spot";

const BOTTOM = 32;
const desktopCard: Box = { left: 589, top: 146, right: 1355, bottom: 753 };
const phoneCard: Box = { left: 24, top: 75, right: 366, bottom: 601 };

function clearOf(vw: number, vh: number, n: number, card: Box) {
  const shown = heightAt(n);
  const leaves = leavesAt(n);
  const { right, fit } = plantSpot(vw, vh, BOTTOM, leaves, shown, card);
  const lo = (vh - BOTTOM - card.bottom) / fit;
  const hi = (vh - BOTTOM - card.top) / fit;
  const beside = vw - right + fit * leftReach(lo, hi, leaves, shown) >= card.right;
  const below = shown * fit <= vh - BOTTOM - card.bottom;
  return { right, fit, beside, below };
}

describe("plant spot", () => {
  it("leaves a small plant where it always stood", () => {
    expect(plantSpot(1440, 900, BOTTOM, leavesAt(25), heightAt(25), desktopCard)).toEqual({ right: HOME_RIGHT, fit: 1, slack: expect.any(Number) });
  });

  it("keeps a grown plant clear of the card on desktop and phone", () => {
    for (const n of [400, 3000, 12_000, 200_000]) {
      const desk = clearOf(1440, 900, n, desktopCard);
      expect(desk.beside || desk.below, `desktop ${n}`).toBe(true);
      const phone = clearOf(390, 844, n, phoneCard);
      expect(phone.beside || phone.below, `phone ${n}`).toBe(true);
      expect(phone.fit).toBeGreaterThan(0);
    }
  });

  it("moves into the corner before it shrinks", () => {
    const { right, fit } = plantSpot(1440, 900, BOTTOM, leavesAt(3000), heightAt(3000), desktopCard);
    expect(right).toBeLessThan(HOME_RIGHT);
    expect(fit).toBeLessThanOrEqual(1);
    const wide = plantSpot(2200, 900, BOTTOM, leavesAt(3000), heightAt(3000), desktopCard);
    expect(wide).toMatchObject({ right: HOME_RIGHT, fit: 1 });
  });

  it("never slides under the backstage corner when it is on the page", () => {
    const { right, fit } = plantSpot(1440, 900, BOTTOM, leavesAt(3000), heightAt(3000), desktopCard, HOME_RIGHT);
    expect(right).toBe(HOME_RIGHT);
    expect(fit).toBeLessThan(1);
  });
});
