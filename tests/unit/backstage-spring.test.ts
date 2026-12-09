import { describe, expect, it } from "vitest";
import {
  dragAngle,
  facesBack,
  isSettled,
  pose,
  releaseTarget,
  restAngle,
  skyTransform,
  stageMetrics,
  stepTurn,
  VelocityTracker,
  type Turn,
} from "../../src/features/backstage/spring";

const run = (turn: Turn, seconds: number, dt = 1 / 60) => {
  const trace: number[] = [];
  for (let t = 0; t < seconds; t += dt) {
    stepTurn(turn, dt);
    trace.push(turn.angle);
  }
  return trace;
};

describe("turn spring", () => {
  it("swings from front to back with a small springy overshoot and settles", () => {
    const turn: Turn = { angle: 0, velocity: 0, target: Math.PI };
    const trace = run(turn, 3);
    const peak = Math.max(...trace);
    expect(peak).toBeGreaterThan(Math.PI * 1.03);
    expect(peak).toBeLessThan(Math.PI * 1.15);
    expect(isSettled(turn)).toBe(true);
    expect(turn.angle).toBeCloseTo(Math.PI, 2);
  });

  it("is stable for long and uneven frames", () => {
    const turn: Turn = { angle: 0, velocity: 0, target: Math.PI };
    run(turn, 10, 0.25);
    expect(Number.isFinite(turn.angle)).toBe(true);
    expect(turn.angle).toBeCloseTo(Math.PI, 2);
  });

  it("ignores negative frame times", () => {
    const turn: Turn = { angle: 1, velocity: 2, target: 0 };
    stepTurn(turn, -1);
    expect(turn).toEqual({ angle: 1, velocity: 2, target: 0 });
  });

  it("is not settled while moving or away from the target", () => {
    expect(isSettled({ angle: Math.PI, velocity: 0.5, target: Math.PI })).toBe(false);
    expect(isSettled({ angle: 3, velocity: 0, target: Math.PI })).toBe(false);
    expect(isSettled({ angle: Math.PI, velocity: 0, target: Math.PI })).toBe(true);
  });
});

describe("release", () => {
  it("settles to the nearer face for a slow release", () => {
    expect(releaseTarget(Math.PI * 0.45, 0)).toBe(0);
    expect(releaseTarget(Math.PI * 0.55, 0)).toBe(Math.PI);
  });

  it("carries a flick through to the far face", () => {
    expect(releaseTarget(Math.PI * 0.3, 4)).toBe(Math.PI);
    expect(releaseTarget(Math.PI * 0.7, -4)).toBe(0);
  });

  it("can spin all the way around back to the front", () => {
    const target = releaseTarget(Math.PI * 1.6, 3);
    expect(target).toBe(Math.PI * 2);
    expect(facesBack(target)).toBe(false);
    expect(restAngle(target)).toBe(0);
  });

  it("knows which face shows for any multiple of a half turn", () => {
    expect(facesBack(0)).toBe(false);
    expect(facesBack(Math.PI)).toBe(true);
    expect(facesBack(-Math.PI)).toBe(true);
    expect(facesBack(Math.PI * 3)).toBe(true);
    expect(restAngle(-Math.PI)).toBe(Math.PI);
  });

  it("maps a drag across three quarters of the width to half a turn", () => {
    expect(dragAngle(0, 1000, 1000 - 0.75 * 1440, 1440)).toBeCloseTo(Math.PI);
    expect(dragAngle(Math.PI, 100, 100 + 0.75 * 390, 390)).toBeCloseTo(0);
  });

  it("measures release velocity from the last samples only", () => {
    const tracker = new VelocityTracker();
    tracker.add(0, 0);
    tracker.add(500, 0);
    tracker.add(550, 0.5);
    tracker.add(600, 1);
    expect(tracker.velocity()).toBeCloseTo(10);
    tracker.reset();
    expect(tracker.velocity()).toBe(0);
  });
});

describe("pose", () => {
  const metrics = stageMetrics(1440, 900);

  it("is exactly the untouched page when facing front", () => {
    const p = pose(0, metrics);
    expect(p).toEqual({ separation: 0, push: 0, pivot: 0, tilt: 0, open: 0 });
    expect(skyTransform(0, p, metrics)).toBe(
      `perspective(${metrics.perspective}px) translateZ(0.00px) rotateX(0.000deg) translateZ(0.00px) rotateY(0.00000rad) translateZ(0.00px)`,
    );
  });

  it("separates the layers early in the turn and opens the curtain only near the back", () => {
    expect(pose(Math.PI * 0.4, metrics).separation).toBe(1);
    expect(pose(Math.PI * 0.4, metrics).open).toBe(0);
    expect(pose(Math.PI, metrics).open).toBe(1);
  });

  it("pulls back furthest when side on", () => {
    expect(pose(Math.PI / 2, metrics).push).toBeGreaterThan(pose(Math.PI, metrics).push);
    expect(pose(Math.PI / 2, metrics).tilt).toBeGreaterThan(pose(Math.PI, metrics).tilt);
  });

  it("scales depth with the viewport and keeps it in bounds", () => {
    expect(stageMetrics(390, 844).depth).toBe(220);
    expect(stageMetrics(1024, 768).depth).toBe(512);
    expect(stageMetrics(2560, 1440).depth).toBe(700);
    expect(stageMetrics(390, 844).perspective).toBeGreaterThanOrEqual(1000);
  });
});
