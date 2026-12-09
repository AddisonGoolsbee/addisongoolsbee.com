import { describe, expect, it } from "vitest";
import { aimAt, groundHit } from "../../src/worlds/moon/aim";
import { normalize, type V3 } from "../../src/worlds/moon/vec";

const eye: V3 = [0, 0, 0];
const ahead: V3 = [0, 0, -1];
const rock = (x: number, z: number) => ({ a: [x, 0, z] as V3, b: [x, 0, z] as V3, radius: 0.4, reach: 4 });

describe("aiming the dot", () => {
  it("hits what is straight ahead and misses what is beside it", () => {
    expect(aimAt(eye, ahead, rock(0, -3))!.miss).toBeLessThan(0);
    expect(aimAt(eye, ahead, rock(1.5, -3))!.miss).toBeGreaterThan(0);
  });

  it("prefers the nearer of two things on the line of sight", () => {
    const near = aimAt(eye, ahead, rock(0.1, -2))!;
    const far = aimAt(eye, ahead, rock(0, -3.5))!;
    expect(near.miss).toBeLessThan(0);
    expect(far.miss).toBeLessThan(0);
    expect(near.distance).toBeLessThan(far.distance);
  });

  it("ignores things out of reach and behind", () => {
    expect(aimAt(eye, ahead, rock(0, -6))).toBeNull();
    expect(aimAt(eye, ahead, rock(0, 3))!.miss).toBeGreaterThan(1);
  });

  it("finds a tall column anywhere along its height", () => {
    const beam = { a: [0, 0, -40] as V3, b: [0, 100, -40] as V3, radius: 1, reach: 200 };
    expect(aimAt(eye, normalize([0, 1, -1]), beam)!.miss).toBeLessThan(0);
    expect(aimAt(eye, normalize([0.3, 1, -1]), beam)!.miss).toBeGreaterThan(0);
  });

  it("counts standing inside the radius as a hit", () => {
    expect(aimAt(eye, ahead, { a: [0, 0, 0.2], b: [0, 0, 0.2], radius: 1, reach: 3 })!.miss).toBeLessThan(0);
  });
});

describe("aiming at the ground", () => {
  const flat = (dir: V3) => 10 / Math.max(1e-6, dir[1]);
  const top: V3 = [0, 11.7, 0];

  it("lands where a downward look meets the ground", () => {
    const hit = groundHit(top, normalize([0, -1, -1]), 5, flat)!;
    expect(hit[1]).toBeCloseTo(10, 0);
    expect(-hit[2]).toBeCloseTo(1.7, 0);
  });

  it("finds nothing when looking at the horizon", () => {
    expect(groundHit(top, ahead, 5, flat)).toBeNull();
  });
});
