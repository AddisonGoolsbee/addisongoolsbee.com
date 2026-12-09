import { describe, expect, it } from "vitest";
import {
  PHYSICS,
  basis,
  createWalker,
  idleInput,
  pushOutOfPillar,
  pushOutOfSphere,
  sphereTop,
  stepWalker,
  type GroundProbe,
  type Walker,
} from "../../src/worlds/moon/walker";
import { angleBetween, dot, length, normalize, surfacePoint, type V3 } from "../../src/worlds/moon/vec";

const R = 36;
const ball: GroundProbe = () => ({ radius: R, source: 0 });
const dt = 1 / 60;

function settle(w: Walker, probe = ball) {
  for (let i = 0; i < 240; i++) stepWalker(w, idleInput(), dt, probe);
}

function run(w: Walker, seconds: number, input: Partial<ReturnType<typeof idleInput>>, probe = ball) {
  const log: { radius: number; grounded: boolean; landed: number }[] = [];
  for (let i = 0; i < Math.round(seconds / dt); i++) {
    const r = stepWalker(w, { ...idleInput(), ...input }, dt, probe);
    log.push({ radius: length(w.pos), grounded: w.grounded, landed: r.landed });
    input = { ...input, jumpPressed: false };
  }
  return log;
}

describe("spherical walking", () => {
  it("falls onto the surface and stands still on it", () => {
    const w = createWalker([0, R + 3, 0], [0, 0, -1]);
    settle(w);
    expect(w.grounded).toBe(true);
    expect(length(w.pos)).toBeCloseTo(R, 6);
    expect(length(w.vel)).toBeLessThan(1e-6);
  });

  it("walks a full great circle in under a minute and stays glued to the ground", () => {
    const w = createWalker([0, R, 0], [0, 0, -1]);
    settle(w);
    const start = normalize(w.pos);
    let travelled = 0;
    let seconds = 0;
    let maxDrift = 0;
    let lastDir = start;
    while (travelled < 2 * Math.PI && seconds < 90) {
      stepWalker(w, { ...idleInput(), moveY: 1 }, dt, ball);
      seconds += dt;
      const dir = normalize(w.pos);
      travelled += angleBetween(lastDir, dir);
      lastDir = dir;
      maxDrift = Math.max(maxDrift, Math.abs(length(w.pos) - R));
      expect(Math.abs(dot(w.fwd, dir))).toBeLessThan(1e-9);
    }
    expect(seconds).toBeLessThan(60);
    expect(maxDrift).toBeLessThan(1e-9);
    expect(angleBetween(normalize(w.pos), start)).toBeLessThan(0.02);
  });

  it("reaches walking speed quickly and stops softly", () => {
    const w = createWalker([0, R, 0], [0, 0, -1]);
    settle(w);
    run(w, 0.5, { moveY: 1 });
    expect(length(w.vel)).toBeGreaterThan(PHYSICS.walkSpeed * 0.95);
    run(w, 0.6, {});
    expect(length(w.vel)).toBeLessThan(0.05);
  });

  it("sprints faster than it walks and normalises diagonal input", () => {
    const w = createWalker([0, R, 0], [0, 0, -1]);
    settle(w);
    run(w, 1, { moveX: 1, moveY: 1 });
    expect(length(w.vel)).toBeCloseTo(PHYSICS.walkSpeed, 1);
    run(w, 1, { moveY: 1, sprint: true });
    expect(length(w.vel)).toBeCloseTo(PHYSICS.sprintSpeed, 1);
  });

  it("turns around the local up axis and keeps the heading tangent", () => {
    const w = createWalker([0, R, 0], [0, 0, -1]);
    settle(w);
    stepWalker(w, { ...idleInput(), turn: Math.PI / 2 }, dt, ball);
    expect(w.fwd[0]).toBeCloseTo(1, 6);
    expect(Math.abs(dot(w.fwd, normalize(w.pos)))).toBeLessThan(1e-9);
    const { right, up } = basis(w);
    expect(dot(right, up)).toBeCloseTo(0, 9);
    expect(right[2]).toBeCloseTo(1, 6);
  });

  it("clamps the look pitch", () => {
    const w = createWalker([0, R, 0], [0, 0, -1]);
    stepWalker(w, { ...idleInput(), look: 9 }, dt, ball);
    expect(w.pitch).toBe(PHYSICS.pitchLimit);
  });
});

describe("low gravity jumps", () => {
  it("rises to v²/2g and lands after about 2v/g", () => {
    const w = createWalker([0, R, 0], [0, 0, -1]);
    settle(w);
    const log = run(w, 4, { jumpPressed: true, jumpHeld: true });
    const apex = Math.max(...log.map((l) => l.radius)) - R;
    const expected = PHYSICS.jumpSpeed ** 2 / (2 * PHYSICS.gravity);
    expect(apex).toBeGreaterThan(expected * 0.97);
    expect(apex).toBeLessThan(expected * 1.03);
    const landing = log.findIndex((l, i) => i > 5 && l.grounded);
    expect(landing * dt).toBeCloseTo((2 * PHYSICS.jumpSpeed) / PHYSICS.gravity, 1);
    expect(log[landing].landed).toBeCloseTo(PHYSICS.jumpSpeed, 0);
    expect(apex).toBeGreaterThan(3);
  });

  it("cuts the jump short when the button is released", () => {
    const w = createWalker([0, R, 0], [0, 0, -1]);
    settle(w);
    const log = run(w, 4, { jumpPressed: true, jumpHeld: false });
    const apex = Math.max(...log.map((l) => l.radius)) - R;
    expect(apex).toBeLessThan(PHYSICS.jumpSpeed ** 2 / (2 * PHYSICS.gravity) * 0.7);
  });

  it("keeps a buffered jump pressed just before landing", () => {
    const w = createWalker([0, R + 0.02, 0], [0, 0, -1]);
    run(w, 0.05, { jumpPressed: true, jumpHeld: true });
    const log = run(w, 1, { jumpHeld: true });
    expect(Math.max(...log.map((l) => l.radius)) - R).toBeGreaterThan(1);
  });

  it("follows the curve: a running jump lands farther than flat ground would allow", () => {
    const w = createWalker([0, R, 0], [0, 0, -1]);
    settle(w);
    run(w, 1, { moveY: 1, sprint: true });
    const start = normalize(w.pos);
    const log = run(w, 8, { moveY: 1, sprint: true, jumpPressed: true, jumpHeld: true });
    const landing = log.findIndex((l, i) => i > 5 && l.grounded);
    const arc = angleBetween(start, normalize(w.pos)) * R;
    expect(landing).toBeGreaterThan(0);
    expect(arc).toBeGreaterThan(PHYSICS.sprintSpeed * ((2 * PHYSICS.jumpSpeed) / PHYSICS.gravity) * 0.98);
  });

  it("drops through a hole where the probe finds no ground", () => {
    const w = createWalker([0, R, 0], [0, 0, -1]);
    settle(w);
    const hole: GroundProbe = (dir, feet) => (dir[2] < -0.05 ? null : ball(dir, feet));
    run(w, 3, { moveY: 1 }, hole);
    expect(w.grounded).toBe(false);
    expect(length(w.pos)).toBeLessThan(R - 2);
  });

  it("steps down slopes without leaving the ground", () => {
    const slope: GroundProbe = (dir) => ({ radius: R - Math.max(0, -dir[2]) * 8, source: 0 });
    const w = createWalker([0, R, 0], [0, 0, -1]);
    settle(w, slope);
    const log = run(w, 1.5, { moveY: 1 }, slope);
    expect(log.every((l) => l.grounded)).toBe(true);
  });
});

describe("colliders", () => {
  it("finds the top of a sphere along a ray from the moon centre", () => {
    const center: V3 = [0, R + 1, 0];
    expect(sphereTop([0, 1, 0], center, 1)).toBeCloseTo(R + 2, 9);
    expect(sphereTop([1, 0, 0], center, 1)).toBeNull();
  });

  it("stands on a boulder low enough to step on", () => {
    const center = surfacePoint([0, 1, 0], [0, 0, -1], 0);
    const probe: GroundProbe = (dir, feet) => {
      const top = sphereTop(dir, [center[0] * R, center[1] * R, center[2] * R], 1.2);
      return top !== null && top <= feet + PHYSICS.stepUp && top > R ? { radius: top, source: 1 } : ball(dir, feet);
    };
    const w = createWalker([0, R + 2, 0], [0, 0, -1]);
    settle(w, probe);
    expect(w.source).toBe(1);
    expect(length(w.pos)).toBeCloseTo(R + 1.2, 6);
  });

  it("pushes the body out of a tall sphere and kills the velocity into it", () => {
    const w = createWalker([0, R, 0], [0, 0, -1]);
    w.vel = [0, 0, -3];
    const hit = pushOutOfSphere(w, [0, R + 1.5, -1], 1.5);
    expect(hit).not.toBeNull();
    expect(w.pos[2]).toBeGreaterThan(0);
    expect(w.vel[2]).toBeCloseTo(0, 9);
  });

  it("pushes the body out of a pillar sideways", () => {
    const w = createWalker([0, R, 0], [0, 0, -1]);
    w.vel = [0, 0, -2];
    expect(pushOutOfPillar(w, [0, R, -0.5], 0.4, R + 2)).toBeCloseTo(2, 6);
    expect(w.pos[2]).toBeCloseTo(0.25, 2);
    expect(w.vel[2]).toBeCloseTo(0, 9);
  });
});
