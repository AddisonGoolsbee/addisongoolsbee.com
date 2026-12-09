import { describe, expect, it } from "vitest";
import { collideBodies, createBody, integrateRotation, kick, stepBody } from "../../src/worlds/moon/body";
import { length, normalize } from "../../src/worlds/moon/vec";

const R = 36;
const surface = () => R;
const dt = 1 / 60;

describe("tumbling rocks", () => {
  it("rests on the surface until kicked", () => {
    const b = createBody([0, R + 0.4, 0], 0.4);
    expect(stepBody(b, dt, surface)).toBe(0);
    expect(b.pos[1]).toBe(R + 0.4);
  });

  it("flies, bounces lower each time, rolls, and falls asleep on the surface", () => {
    const b = createBody([0, R + 0.4, 0], 0.4);
    kick(b, [0, 4, -5], [3, 0, 0]);
    const impacts: number[] = [];
    let t = 0;
    while (!b.asleep && t < 30) {
      const hit = stepBody(b, dt, surface);
      if (hit > 0.5) impacts.push(hit);
      t += dt;
    }
    expect(b.asleep).toBe(true);
    expect(impacts.length).toBeGreaterThanOrEqual(2);
    expect(impacts[1]).toBeLessThan(impacts[0]);
    expect(length(b.pos)).toBeCloseTo(R + 0.4, 6);
    expect(b.pos[1]).toBeLessThan(R + 0.4);
  });

  it("keeps rotations unit length", () => {
    let q: [number, number, number, number] = [0, 0, 0, 1];
    for (let i = 0; i < 600; i++) q = integrateRotation(q, [2, -1, 0.5], dt);
    expect(Math.hypot(...q)).toBeCloseTo(1, 9);
  });

  it("separates overlapping rocks and passes momentum along", () => {
    const a = createBody([0, R + 0.4, 0], 0.4);
    const b = createBody([0, R + 0.4, -0.7], 0.4);
    a.vel = [0, 0, -2];
    expect(collideBodies(a, b)).toBeGreaterThan(0);
    expect(length([a.pos[0] - b.pos[0], a.pos[1] - b.pos[1], a.pos[2] - b.pos[2]])).toBeCloseTo(0.8, 6);
    expect(b.vel[2]).toBeLessThan(-1);
    expect(normalize(b.vel)[2]).toBeCloseTo(-1, 6);
    expect(b.asleep).toBe(false);
  });
});
