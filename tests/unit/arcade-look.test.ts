import { describe, expect, it } from "vitest";
import { PITCH_MAX, PITCH_MIN, clampPitch, clampYaw, edgePush, yawLimit } from "../../src/worlds/arcade/room/look";
import { stationAngle } from "../../src/worlds/arcade/room/stations";

describe("room mouse look", () => {
  it("turns only in the outer 12% of the window, faster toward the edge", () => {
    expect(edgePush(500, 1000)).toBe(0);
    expect(edgePush(121, 1000)).toBe(0);
    expect(edgePush(879, 1000)).toBe(0);
    expect(edgePush(60, 1000)).toBeCloseTo(-0.5, 9);
    expect(edgePush(0, 1000)).toBe(-1);
    expect(edgePush(940, 1000)).toBeCloseTo(0.5, 9);
    expect(edgePush(1000, 1000)).toBe(1);
    expect(Math.abs(edgePush(20, 1000))).toBeGreaterThan(Math.abs(edgePush(80, 1000)));
  });

  it("keeps the view on the arc of stops and the pitch comfortable", () => {
    expect(clampYaw(0.2, 5)).toBe(0.2);
    expect(clampYaw(99, 5)).toBe(yawLimit(5));
    expect(clampYaw(-99, 5)).toBe(-yawLimit(5));
    expect(yawLimit(5)).toBeGreaterThan(stationAngle(4, 5));
    expect(clampPitch(1)).toBe(PITCH_MAX);
    expect(clampPitch(-1)).toBe(PITCH_MIN);
  });
});
