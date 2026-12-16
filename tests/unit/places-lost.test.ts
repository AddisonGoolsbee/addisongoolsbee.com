// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Scene, Vector3 } from "three";
import { createJug } from "../../src/engine/props/jug";
import { END_Z, HOUR, SCALE, TABLE, TOLERANCE, balance, behindBooth, jugMass, panAt, pastEnd, tiltFor } from "../../src/worlds/lost/layout";
import { carry, createPhysics, drivePans, driveTable, panLoad } from "../../src/worlds/lost/physics";

const run = (seconds: number, step: (h: number) => void) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) step(1 / 60);
};

describe("the claims scale", () => {
  it("only balances an hour against about half a jug", () => {
    expect(balance(HOUR, jugMass(1))).toBe(false);
    expect(balance(HOUR, jugMass(0))).toBe(false);
    expect(balance(HOUR, jugMass(0.45))).toBe(false);
    const half = (HOUR - jugMass(0)) / (jugMass(1) - jugMass(0));
    expect(balance(HOUR, jugMass(half))).toBe(true);
    expect(balance(HOUR, jugMass(half + 0.05))).toBe(false);
    expect(TOLERANCE).toBeLessThan(1);
  });

  it("tips toward the heavier pan", () => {
    const p = new Vector3();
    expect(panAt(1, tiltFor(HOUR, 30), p).y).toBeLessThan(SCALE.pan);
    expect(panAt(1, tiltFor(HOUR, 0), p).y).toBeGreaterThan(SCALE.pan);
    expect(tiltFor(5, 5)).toBe(0);
  });

  it("weighs a jug standing on the pan by how much water is left in it", () => {
    const p = createPhysics();
    const scene = new Scene();
    drivePans(p, 0, 1 / 60);
    const top = p.pans[1].position.clone().setY(p.pans[1].position.y + 0.06);
    const jug = createJug(p.world, scene, { position: top, fill: 0.6, capped: true });
    run(1, (h) => {
      drivePans(p, 0, h);
      p.world.step(h);
    });
    const weigh = (b: unknown) => (b === jug.body ? jugMass(jug.fill) : 0);
    expect(panLoad(p, p.pans[1], weigh as never)).toBeCloseTo(jugMass(0.6), 3);
    expect(panLoad(p, p.pans[0], weigh as never)).toBe(0);
    jug.dispose();
  });
});

describe("the end of the universe", () => {
  it("takes things past the end, not things on the floor", () => {
    expect(pastEnd(new Vector3(0, 0.3, END_Z + 1))).toBe(false);
    expect(pastEnd(new Vector3(0, -2, END_Z - 1))).toBe(true);
    expect(pastEnd(new Vector3(0, 3, END_Z - 6))).toBe(true);
  });

  it("carries what sits on the turntable out from behind the booth", () => {
    const p = createPhysics();
    const scene = new Scene();
    const jug = createJug(p.world, scene, { position: new Vector3(TABLE.x - 2.1, TABLE.h + 0.01, TABLE.z), fill: 1 });
    run(0.5, (h) => {
      driveTable(p, 0, h);
      p.world.step(h);
    });
    expect(behindBooth(jug.body.position)).toBe(true);
    let angle = 0;
    run(6, (h) => {
      const next = Math.max(-Math.PI, angle - h * TABLE.speed);
      carry(jug.body, (next - angle) / h);
      angle = next;
      driveTable(p, angle, h);
      p.world.step(h);
    });
    expect(behindBooth(jug.body.position)).toBe(false);
    expect(jug.body.position.x).toBeGreaterThan(TABLE.x + 1.5);
    expect(jug.fill).toBeGreaterThan(0.95);
    jug.dispose();
  });
});
