import { describe, expect, it } from "vitest";
import { G, apexHeight, arcAt, arcBetween, arcVelocity, handX, scoopAt } from "../../src/worlds/arcade/games/juggle/physics";
import {
  ADD_AT,
  MAX_BALLS,
  assistFor,
  beatOf,
  catchPoints,
  catchWindow,
  flightTime,
  multiplier,
  openArrival,
  snapArrival,
} from "../../src/worlds/arcade/games/juggle/rhythm";

describe("ballistic arcs", () => {
  it("starts and lands exactly at the requested points and time", () => {
    const arc = arcBetween(2, { x: -0.2, y: 1 }, { x: 0.46, y: 1.1 }, 1.3);
    expect(arcAt(arc, 2)).toEqual({ x: -0.2, y: 1 });
    const end = arcAt(arc, 3.3);
    expect(end.x).toBeCloseTo(0.46, 9);
    expect(end.y).toBeCloseTo(1.1, 9);
  });

  it("peaks at g t squared over eight for a level throw", () => {
    const flight = 1.5;
    const arc = arcBetween(0, { x: 0, y: 1 }, { x: 0, y: 1 }, flight);
    expect(arcAt(arc, flight / 2).y - 1).toBeCloseTo(apexHeight(flight), 9);
    expect(apexHeight(flight)).toBeCloseTo((G * flight * flight) / 8, 9);
    expect(arcVelocity(arc, flight / 2).y).toBeCloseTo(0, 9);
  });

  it("falls with constant gravity", () => {
    const arc = arcBetween(0, { x: 0, y: 0 }, { x: 1, y: 0 }, 1);
    const a = arcVelocity(arc, 0.2).y - arcVelocity(arc, 0.7).y;
    expect(a / 0.5).toBeCloseTo(G, 9);
  });

  it("throws from inside and catches outside, mirrored between hands", () => {
    expect(handX(0, "catch")).toBe(-handX(1, "catch"));
    expect(Math.abs(handX(1, "throw"))).toBeLessThan(Math.abs(handX(1, "catch")));
  });

  it("scoops down between the catch point and the throw point", () => {
    const from = { x: 0.46, y: 1 };
    const to = { x: 0.2, y: 1 };
    expect(scoopAt(from, to, 0)).toEqual(from);
    expect(scoopAt(from, to, 1).x).toBeCloseTo(0.2, 9);
    expect(scoopAt(from, to, 0.5).y).toBeLessThan(1);
  });
});

describe("rhythm", () => {
  it("raises the pattern and quickens the beat as balls are added", () => {
    for (let n = 2; n <= MAX_BALLS; n++) {
      expect(flightTime(n)).toBeGreaterThanOrEqual(flightTime(n - 1));
      expect(beatOf(n)).toBeLessThan(beatOf(n - 1));
    }
    expect(flightTime(MAX_BALLS)).toBeLessThanOrEqual(2.1);
    expect(ADD_AT).toHaveLength(MAX_BALLS - 1);
  });

  it("starts with a generous catch window that tightens to a floor", () => {
    const start = catchWindow(0);
    const later = catchWindow(80);
    const floor = catchWindow(10_000);
    expect(start.early + start.late).toBeCloseTo(0.48, 9);
    expect(catchWindow(8).early).toBeCloseTo(0.14 * Math.pow(0.991, 8), 9);
    expect(later.early).toBeLessThan(start.early);
    expect(later.late).toBeLessThan(start.late);
    expect(floor).toEqual({ early: 0.06, late: 0.075, perfect: 0.035 });
    expect(start.perfect).toBeLessThan(start.early);
  });

  it("eases the rhythm assist off as the run goes on", () => {
    expect(assistFor(0)).toBe(1);
    expect(assistFor(100)).toBeCloseTo(0.6, 9);
    expect(assistFor(1000)).toBe(0.55);
  });

  it("scores balls in the air, doubled for perfect, times the combo multiplier", () => {
    expect(catchPoints(1, false, 1)).toBe(1);
    expect(catchPoints(3, true, 1)).toBe(6);
    expect(catchPoints(3, true, 25)).toBe(18);
    expect(multiplier(9)).toBe(1);
    expect(multiplier(10)).toBe(2);
    expect(multiplier(500)).toBe(8);
  });

  it("snaps a sloppy throw onto the beat grid", () => {
    expect(snapArrival(3.04, 2, [], 0.5, 1, 1)).toBeCloseTo(3, 9);
    expect(snapArrival(3.04, 2, [], 0.5, 1, 0.5)).toBeCloseTo(3.02, 9);
  });

  it("moves to the neighbouring slot when the nearest is taken, and keeps raw time when all are", () => {
    expect(snapArrival(3.2, 2, [3], 0.5, 1, 1)).toBeCloseTo(3.5, 9);
    expect(snapArrival(3.2, 2, [2.5, 3, 3.5], 0.5, 1, 1)).toBeCloseTo(3.2, 9);
  });

  it("never snaps a throw shorter than the minimum flight", () => {
    expect(snapArrival(2.24, 2.1, [], 0.5, 1, 1)).toBeCloseTo(2.5, 9);
  });

  it("drops a new ball into the widest gap in the pattern", () => {
    expect(openArrival(5, 1, [])).toBe(5);
    expect(openArrival(5, 1, [5, 6])).toBeCloseTo(5.5, 6);
    expect(openArrival(5, 1, [5.2])).toBeCloseTo(6, 6);
  });
});
