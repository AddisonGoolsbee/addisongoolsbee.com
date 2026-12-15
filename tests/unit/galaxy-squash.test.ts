import { describe, expect, it } from "vitest";
import { squashStep } from "../../src/worlds/galaxy/avatar";

const kick = () => ({ x: 0, v: -3 });

describe("gnome squash spring", () => {
  it.each([0.095, 0.1])("settles to rest on %s s frames", (dt) => {
    const s = kick();
    for (let i = 0; i < 120; i++) squashStep(s, dt);
    expect(Math.abs(s.x)).toBeLessThan(1e-6);
    expect(Math.abs(s.v)).toBeLessThan(1e-6);
  });

  it("moves exactly as one step per frame at 60 fps", () => {
    const s = kick();
    const ref = kick();
    const dt = 1 / 60;
    for (let i = 0; i < 60; i++) {
      squashStep(s, dt);
      ref.v += (-ref.x * 180 - ref.v * 14) * dt;
      ref.x += ref.v * dt;
      expect(s.x).toBe(ref.x);
      expect(s.v).toBe(ref.v);
    }
  });
});
