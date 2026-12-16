// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { CharacterController, probe, zone } from "../../src/engine/physics3d";
import { BUBBLE, G, OMEGA, R_WATER, Z_CAP, inward, phiOf, rOf, radial } from "../../src/worlds/inside/layout";
import { createPhysics, stepBubbles } from "../../src/worlds/inside/physics";

const run = (seconds: number, step: (h: number) => void) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) step(1 / 60);
};

describe("spin gravity", () => {
  it("pulls straight away from the axis at omega squared r", () => {
    const f = zone.spin(new Vector3(), new Vector3(0, 0, 1), 2);
    const g = new Vector3();
    probe(f, new Vector3(3, 0, 7), g);
    expect(g.x).toBeCloseTo(12, 6);
    expect(g.y).toBeCloseTo(0, 6);
    expect(g.z).toBeCloseTo(0, 6);
  });

  it("gives earth weight on the water of the jug", () => {
    expect(OMEGA * OMEGA * R_WATER).toBeCloseTo(G, 6);
  });
});

describe("inside the jug", () => {
  it("stands on the water and walks all the way round the drum", () => {
    const p = createPhysics();
    const c = new CharacterController(p.world, { position: radial(0, R_WATER, 2), up: inward(0) });
    run(1, (h) => p.world.step(h));
    expect(c.grounded).toBe(true);
    expect(rOf(c.feet)).toBeCloseTo(R_WATER, 0);
    c.yaw = Math.PI / 2;
    c.input = { x: 0, z: 1, run: false, jump: false };
    let turned = 0;
    let last = phiOf(c.feet);
    run(30, (h) => {
      p.world.step(h);
      const now = phiOf(c.feet);
      turned += Math.atan2(Math.sin(now - last), Math.cos(now - last));
      last = now;
    });
    expect(Math.abs(turned)).toBeGreaterThan(Math.PI * 2);
    expect(Math.abs(rOf(c.feet) - R_WATER)).toBeLessThan(0.3);
  });

  it("rides a bubble up from the vent, crosses the axis and lands on the far side", () => {
    const p = createPhysics();
    const c = new CharacterController(p.world, { position: radial(BUBBLE.phi, R_WATER, BUBBLE.z), up: inward(BUBBLE.phi) });
    const clock = { t: 0, next: 0.5 };
    let minR = 99;
    p.world.onStep((h) => {
      stepBubbles(p, clock, h, () => {});
      minR = Math.min(minR, rOf(c.feet));
    });
    run(14, (h) => p.world.step(h));
    expect(minR).toBeLessThan(2.5);
    expect(c.grounded).toBe(true);
    expect(Math.abs(Math.atan2(Math.sin(phiOf(c.feet) - BUBBLE.phi), Math.cos(phiOf(c.feet) - BUBBLE.phi)))).toBeGreaterThan(1.5);
  });

  it("walks off the water, up the shoulder and into the neck to the cap", () => {
    const p = createPhysics();
    const c = new CharacterController(p.world, { position: radial(0, R_WATER, 10), up: inward(0) });
    c.yaw = Math.PI;
    run(0.5, (h) => p.world.step(h));
    c.input = { x: 0, z: 1, run: false, jump: false };
    run(12, (h) => p.world.step(h));
    expect(c.feet.z).toBeGreaterThan(Z_CAP - 1.5);
    expect(rOf(c.feet)).toBeLessThan(4);
  });

  it("keeps the cap in the neck", () => {
    const p = createPhysics();
    expect(p.cap.position.z).toBeGreaterThan(Z_CAP);
  });
});
