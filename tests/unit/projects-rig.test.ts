import { describe, expect, it } from "vitest";
import { TAU } from "../../src/worlds/projects/layout";
import { createRig, fling, flyTo, look, MAX_DIST, MAX_PITCH, MIN_DIST, shortestAngle, stepRig, zoom } from "../../src/worlds/projects/rig";

const still = { yaw: 0, pitch: 0, dist: 0 };
const run = (rig: ReturnType<typeof createRig>, seconds: number, drive = still) => {
  for (let t = 0; t < seconds; t += 1 / 60) stepRig(rig, drive, 1 / 60);
};

describe("camera rig", () => {
  it("takes the short way around", () => {
    expect(shortestAngle(0.1, TAU - 0.1)).toBeCloseTo(-0.2);
    expect(shortestAngle(TAU - 0.1, 0.1)).toBeCloseTo(0.2);
    expect(shortestAngle(1, 1 + Math.PI / 2)).toBeCloseTo(Math.PI / 2);
  });

  it("clamps looking up and down", () => {
    const rig = createRig();
    look(rig, 0, 5);
    expect(rig.pitch).toBe(MAX_PITCH);
    look(rig, 0, -10);
    expect(rig.pitch).toBe(-MAX_PITCH);
  });

  it("flies to a target with a springy overshoot and settles", () => {
    const rig = createRig(0.2, 0, 0);
    flyTo(rig, 1.2, 0.3, 0.5);
    let peak = 0;
    for (let t = 0; t < 3; t += 1 / 60) {
      stepRig(rig, still, 1 / 60);
      peak = Math.max(peak, rig.yaw);
    }
    expect(peak).toBeGreaterThan(1.2);
    expect(rig.yaw).toBeCloseTo(1.2, 3);
    expect(rig.pitch).toBeCloseTo(0.3, 3);
    expect(rig.dist).toBeCloseTo(0.5, 3);
  });

  it("flies without overshoot when bounce is off", () => {
    const rig = createRig(0.2, 0, 0);
    flyTo(rig, 1.2, 0, 0, false);
    let peak = 0;
    for (let t = 0; t < 3; t += 1 / 60) {
      stepRig(rig, still, 1 / 60);
      peak = Math.max(peak, rig.yaw);
    }
    expect(peak).toBeLessThanOrEqual(1.2 + 1e-6);
  });

  it("crosses the seam toward a target instead of spinning the long way", () => {
    const rig = createRig(0.1, 0, 0);
    flyTo(rig, TAU - 0.1, 0, 0, false);
    let min = Infinity;
    for (let t = 0; t < 3; t += 1 / 60) {
      stepRig(rig, still, 1 / 60);
      min = Math.min(min, Math.abs(shortestAngle(rig.yaw, 0)));
    }
    expect(rig.yaw).toBeCloseTo(TAU - 0.1, 3);
    expect(min).toBeLessThan(0.11);
  });

  it("keeps drifting after a fling and comes to rest", () => {
    const rig = createRig();
    fling(rig, 1, 0);
    run(rig, 0.25);
    const early = rig.yaw;
    expect(early).toBeGreaterThan(0.1);
    run(rig, 4);
    const settledYaw = rig.yaw;
    run(rig, 1);
    expect(rig.yaw).toBeCloseTo(settledYaw, 3);
  });

  it("zooms within limits and drives with keys", () => {
    const rig = createRig();
    zoom(rig, 10);
    expect(rig.distGoal).toBe(MAX_DIST);
    zoom(rig, -10);
    expect(rig.distGoal).toBe(MIN_DIST);
    const keys = createRig();
    run(keys, 1, { yaw: 1, pitch: 0, dist: 1 });
    expect(keys.yaw).toBeGreaterThan(0.3);
    expect(keys.dist).toBeGreaterThan(0.3);
  });

  it("drops a fly-to when the user takes over", () => {
    const rig = createRig();
    flyTo(rig, 2, 0, 0);
    look(rig, 0.1, 0);
    expect(rig.goal).toBeNull();
  });
});
