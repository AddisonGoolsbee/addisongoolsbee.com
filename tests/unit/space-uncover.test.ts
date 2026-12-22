// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { coverRect, emptyMask, isCovered, nearestSeen } from "../../src/features/space/uncover";
import { lively, Toy } from "../../src/features/space/physics";

const screen = { minX: 20, maxX: 1260, minY: 20, maxY: 780 };

describe("nearest seen spot", () => {
  const mask = emptyMask(1280, 800, 6);
  coverRect(mask, { left: 500, top: 200, right: 1200, bottom: 600 });

  it("slides out over the nearest edge, just past it", () => {
    const spot = nearestSeen(mask, 560, 400, 30, screen)!;
    expect(isCovered(mask, spot.x, spot.y)).toBe(false);
    expect(spot.x).toBeLessThan(500);
    expect(500 - spot.x).toBeLessThan(30);
    expect(Math.abs(spot.y - 400)).toBeLessThan(6);
  });

  it("picks the top edge when it is closer", () => {
    const spot = nearestSeen(mask, 850, 220, 30, screen)!;
    expect(spot.y).toBeLessThan(200);
    expect(Math.abs(spot.x - 850)).toBeLessThan(6);
  });

  it("stays on screen when the nearest edge is off it", () => {
    const full = emptyMask(400, 300, 6);
    coverRect(full, { left: 0, top: 0, right: 400, bottom: 150 });
    const spot = nearestSeen(full, 30, 40, 20, { minX: 20, maxX: 380, minY: 20, maxY: 280 })!;
    expect(spot.y).toBeGreaterThan(150);
    expect(spot.x).toBeGreaterThanOrEqual(20);
  });

  it("finds nothing when everything is covered", () => {
    const all = emptyMask(200, 200, 6);
    coverRect(all, { left: 0, top: 0, right: 200, bottom: 200 });
    expect(nearestSeen(all, 100, 100, 20, { minX: 20, maxX: 180, minY: 20, maxY: 180 })).toBeNull();
  });
});

describe("nudge", () => {
  it("reaches the spot from a moving start within half a second without overshoot", () => {
    const toy = new Toy(lively);
    toy.release(80, 0);
    toy.nudge(-120, 40);
    let t = 0;
    let past = false;
    while (toy.mode === "nudging" && t < 2) {
      toy.step(1 / 60);
      t += 1 / 60;
      if (toy.x < -121) past = true;
    }
    expect(toy.mode).toBe("rest");
    expect([toy.x, toy.y]).toEqual([-120, 40]);
    expect(t).toBeLessThan(0.9);
    expect(past).toBe(false);
  });

  it("predicts where a coasting throw comes to rest", () => {
    const toy = new Toy(lively);
    toy.release(140, -70);
    const end = toy.restsAt();
    for (let i = 0; i < 600 && toy.mode === "flying"; i++) toy.step(1 / 240);
    expect(Math.abs(toy.x - end.x)).toBeLessThan(12);
    expect(Math.abs(toy.y - end.y)).toBeLessThan(6);
  });
});
