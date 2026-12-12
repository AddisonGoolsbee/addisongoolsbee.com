import { beforeEach, describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { BUBBLE, R_NECK, R_WATER, inward, rOf, radial } from "../../src/worlds/inside/layout";
import { createPhysics, stepBubbles } from "../../src/worlds/inside/physics";
import { CORK, JAR, mountHidden } from "../../src/worlds/inside/hidden";
import { sim } from "./hidden-harness";

const inside = (phi: number, r: number, z: number) => {
  const p = createPhysics();
  const clock = { t: 0, next: 0.5 };
  return sim({ world: p.world, gravity: [], feet: radial(phi, r, z), up: inward(phi), mount: mountHidden, before: (_w, h) => stepBubbles(p, clock, h, () => {}) });
};

beforeEach(() => localStorage.clear());

describe("the jar in the neck", () => {
  const mouth = radial(JAR.phi, R_NECK, JAR.z);

  it("catches you when you jump straight across the axis from the far wall", () => {
    const s = inside(JAR.phi + Math.PI, R_NECK, JAR.z);
    s.run(0.6);
    expect(s.character.grounded).toBe(true);
    s.jump(3);
    s.run(1);
    expect(s.reached("inside-jar")).toBe(true);
    s.act("hidden-find-inside-jar");
  });

  it("keeps out anyone who walks up to the glass", () => {
    for (const run of [false, true]) {
      const s = inside(JAR.phi, R_NECK, JAR.z - 2.4);
      s.run(0.6);
      s.walkTo(mouth, { seconds: 4, run });
      s.run(0.5);
      expect(s.reached("inside-jar")).toBe(false);
      expect(s.distance(mouth)).toBeGreaterThan(0.8);
    }
  });

  it("throws you clear if you jump at it from beside", () => {
    for (const run of [false, true])
      for (const [dphi, dz] of [[0, -1.6], [0, -2.2], [0, 1.8], [0.48, 0], [-0.6, 0.3]]) {
        const s = inside(JAR.phi + dphi, R_NECK, JAR.z + dz);
        s.run(0.6);
        s.hop(mouth, { seconds: 4, run });
        s.run(1);
        expect(s.reached("inside-jar")).toBe(false);
      }
  });

  it("misses when the jump across is off line", () => {
    for (const dz of [-1.2, 1.2]) {
      const s = inside(JAR.phi + Math.PI, R_NECK, JAR.z + dz);
      s.run(0.6);
      s.jump(3);
      s.run(1);
      expect(s.reached("inside-jar")).toBe(false);
    }
  });
});

describe("the cork crumb over the vent", () => {
  const cork = radial(CORK.phi, CORK.top, CORK.z);

  it("is a step off a bubble at the top of its rise", () => {
    const s = inside(BUBBLE.phi, R_WATER, BUBBLE.z);
    expect(s.until(10, () => rOf(s.feet()) < CORK.top - 0.4)).toBe(true);
    s.walkTo(cork, { seconds: 3, within: 0.4 });
    s.run(1.5);
    expect(s.character.grounded).toBe(true);
    expect(Math.abs(rOf(s.feet()) - CORK.top)).toBeLessThan(0.15);
    expect(s.reached("inside-cork")).toBe(true);
  });

  it("is out of reach from the water below", () => {
    for (const run of [false, true]) {
      const s = inside(CORK.phi, R_WATER, CORK.z + 3);
      s.run(0.6);
      let low = 99;
      s.walkTo(radial(CORK.phi, R_WATER, CORK.z), { seconds: 3, run, jump: () => (low = Math.min(low, rOf(s.feet()))) > 0 && s.character.grounded });
      s.jump(2);
      s.run(1);
      expect(s.reached("inside-cork")).toBe(false);
    }
  });

  it("drops you back in the water if you step off the bubble early", () => {
    const s = inside(BUBBLE.phi, R_WATER, BUBBLE.z);
    expect(s.until(10, () => rOf(s.feet()) < 6.5)).toBe(true);
    s.walkTo(cork, { seconds: 3, within: 0.4 });
    s.run(3);
    expect(s.reached("inside-cork")).toBe(false);
    expect(rOf(s.feet())).toBeGreaterThan(R_WATER - 1);
  });
});
