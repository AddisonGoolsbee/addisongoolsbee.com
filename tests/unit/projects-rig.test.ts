import { describe, expect, it } from "vitest";
import { TAU } from "../../src/worlds/projects/layout";
import { createRig, flyTo, MAX_DIST, MAX_PITCH, MIN_DIST, shortestAngle, stepRig, turn, zoom } from "../../src/worlds/projects/rig";

const run = (rig: ReturnType<typeof createRig>, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) stepRig(rig, 1 / 60);
};

describe("camera rig", () => {
  it("takes the short way around", () => {
    expect(shortestAngle(0.1, TAU - 0.1)).toBeCloseTo(-0.2);
    expect(shortestAngle(TAU - 0.1, 0.1)).toBeCloseTo(0.2);
    expect(shortestAngle(1, 1 + Math.PI / 2)).toBeCloseTo(Math.PI / 2);
  });

  it("clamps looking up and down", () => {
    const rig = createRig();
    turn(rig, 0, 5);
    expect(rig.pitch).toBe(MAX_PITCH);
    turn(rig, 0, -10);
    expect(rig.pitch).toBe(-MAX_PITCH);
  });

  it("flies to a target with a springy overshoot and settles", () => {
    const rig = createRig(0.2, 0, 0);
    flyTo(rig, 1.2, 0.3, 0.5);
    let peak = 0;
    for (let t = 0; t < 3; t += 1 / 60) {
      stepRig(rig, 1 / 60);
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
      stepRig(rig, 1 / 60);
      peak = Math.max(peak, rig.yaw);
    }
    expect(peak).toBeLessThanOrEqual(1.2 + 1e-6);
  });

  it("crosses the seam toward a target instead of spinning the long way", () => {
    const rig = createRig(0.1, 0, 0);
    flyTo(rig, TAU - 0.1, 0, 0, false);
    let min = Infinity;
    for (let t = 0; t < 3; t += 1 / 60) {
      stepRig(rig, 1 / 60);
      min = Math.min(min, Math.abs(shortestAngle(rig.yaw, 0)));
    }
    expect(rig.yaw).toBeCloseTo(TAU - 0.1, 3);
    expect(min).toBeLessThan(0.11);
  });

  it("stays exactly where a turn leaves it", () => {
    const rig = createRig();
    turn(rig, 0.4, 0.1);
    run(rig, 2);
    expect(rig.yaw).toBeCloseTo(0.4, 6);
    expect(rig.pitch).toBeCloseTo(0.1, 6);
  });

  it("zooms within limits and dollies there", () => {
    const rig = createRig();
    zoom(rig, 10);
    expect(rig.distGoal).toBe(MAX_DIST);
    run(rig, 3);
    expect(rig.dist).toBeCloseTo(MAX_DIST, 3);
    zoom(rig, -10);
    expect(rig.distGoal).toBe(MIN_DIST);
  });

  it("drops a fly-to when the user takes over", () => {
    const rig = createRig();
    flyTo(rig, 2, 0, 0);
    turn(rig, 0.1, 0);
    expect(rig.goal).toBeNull();
  });
});
