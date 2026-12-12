import { describe, expect, it } from "vitest";
import { STAGE } from "../../src/engine/physics2d/layers";
import { capSpeed, GRIP, gripForce, nudge } from "../../src/features/backstage/grip";

describe("grip", () => {
  it("moves light things on the same spring whatever they weigh", () => {
    const a = gripForce(0.25, 40, 0, 0, 0);
    const b = gripForce(1, 40, 0, 0, 0);
    expect(a.x / 0.25).toBeCloseTo(b.x, 6);
  });

  it("caps the pull, so a full water jug lags but can still be lifted", () => {
    const jug = 19;
    const f = gripForce(jug, 0, -400, 0, 0);
    expect(Math.hypot(f.x, f.y)).toBeCloseTo(GRIP.cap, 3);
    expect(-f.y).toBeGreaterThan(jug * STAGE.gravity);
    const ball = gripForce(0.25, 0, -400, 0, 0);
    expect(-ball.y / 0.25).toBeGreaterThan(-f.y / jug * 4);
  });

  it("damps the hand against the point's motion", () => {
    expect(gripForce(1, 0, 0, 100, 0).x).toBeLessThan(0);
  });

  it("limits a throw to a speed the stage can catch", () => {
    const v = capSpeed(9000, 0);
    expect(v.x).toBe(GRIP.top);
    expect(capSpeed(30, -40)).toEqual({ x: 30, y: -40 });
  });

  it("shoves sideways high up and lifts from the middle, gently for heavy things", () => {
    const light = nudge("ArrowRight", 0.25)!;
    const heavy = nudge("ArrowRight", 19)!;
    expect(light.high).toBe(true);
    expect(light.x).toBeGreaterThan(heavy.x);
    expect(nudge("ArrowLeft", 1)!.x).toBeLessThan(0);
    expect(nudge("ArrowUp", 1)).toMatchObject({ x: 0, high: false });
    expect(nudge("Enter", 1)).toBeNull();
  });
});
