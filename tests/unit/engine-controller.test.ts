import { describe, expect, it } from "vitest";
import { Quaternion, Vector3 } from "three";
import {
  CharacterController,
  World,
  box,
  dominantField,
  flight,
  gravityAt,
  planet,
  solveLaunch,
  sphere,
  uniform,
} from "../../src/engine/physics3d";

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

function flat() {
  const w = new World({ gravity: [uniform(v(0, -9.81, 0))] });
  w.add({ shape: box(60, 1, 60), kind: "static", position: v(0, -0.5, 0) });
  return w;
}

const run = (w: World, seconds: number, each?: () => void) => {
  for (let i = 0; i < Math.round(seconds / w.fixed); i++) {
    each?.();
    w.fixedStep();
  }
};

describe("character controller", () => {
  it("floats at ride height and walks at its speed", () => {
    const w = flat();
    const c = new CharacterController(w, { position: v(0, 0, 0) });
    run(w, 1);
    expect(c.grounded).toBe(true);
    expect(Math.abs(c.feet.y)).toBeLessThan(0.03);
    c.input = { x: 0, z: 1, run: false, jump: false };
    run(w, 1);
    const start = c.body.position.z;
    run(w, 1);
    expect(start - c.body.position.z).toBeCloseTo(4.2, 0);
  });

  it("jumps once per press and lands again", () => {
    const w = flat();
    const c = new CharacterController(w, { position: v(0, 0, 0) });
    run(w, 0.5);
    let peak = 0;
    c.input = { x: 0, z: 0, run: false, jump: true };
    run(w, 1.4, () => (peak = Math.max(peak, c.feet.y)));
    c.input = { x: 0, z: 0, run: false, jump: false };
    run(w, 0.5);
    expect(c.jumps).toBe(1);
    expect(peak).toBeGreaterThan(1.1);
    expect(c.grounded).toBe(true);
  });

  it("climbs a low step and is stopped by a tall one", () => {
    const climb = (height: number) => {
      const w = flat();
      w.add({ shape: box(4, height, 20), kind: "static", position: v(0, height / 2, -11) });
      const c = new CharacterController(w, { position: v(0, 0, 0) });
      run(w, 0.5);
      c.input = { x: 0, z: 1, run: false, jump: false };
      run(w, 2);
      return c;
    };
    const low = climb(0.3);
    expect(low.body.position.z).toBeLessThan(-1.5);
    expect(low.feet.y).toBeCloseTo(0.3, 1);
    const tall = climb(0.65);
    expect(tall.body.position.z).toBeGreaterThan(-1.1);
    expect(tall.feet.y).toBeLessThan(0.1);
  });

  it("walks up a gentle slope and slides off a steep one", () => {
    const slope = (degrees: number) => {
      const w = flat();
      const a = (degrees * Math.PI) / 180;
      const q = new Quaternion().setFromAxisAngle(v(1, 0, 0), a);
      w.add({ shape: box(4, 0.2, 12), kind: "static", quaternion: q, position: v(0, Math.sin(a) * 6 - 0.1, -6 + 6 * (1 - Math.cos(a))) });
      const c = new CharacterController(w, { position: v(0, 0.3, 1) });
      run(w, 0.5);
      c.input = { x: 0, z: 1, run: false, jump: false };
      run(w, 2.5);
      return c;
    };
    expect(slope(25).feet.y).toBeGreaterThan(2.5);
    expect(slope(62).feet.y).toBeLessThan(0.8);
  });

  it("pushes bodies it walks into and is pushed by bodies thrown at it", () => {
    const w = flat();
    const crate = w.add({ shape: box(0.5, 0.5, 0.5), position: v(0, 0.25, -2), mass: 4 });
    const c = new CharacterController(w, { position: v(0, 0, 0) });
    run(w, 0.5);
    c.input = { x: 0, z: 1, run: false, jump: false };
    run(w, 2);
    expect(crate.position.z).toBeLessThan(-3);
    c.input = { x: 0, z: 0, run: false, jump: false };
    run(w, 0.5);
    const before = c.body.position.clone();
    w.add({ shape: sphere(0.3), position: c.body.position.clone().add(v(3, 0.2, 0)), velocity: v(-14, 0, 0), mass: 30 });
    run(w, 0.4);
    expect(c.body.position.x).toBeLessThan(before.x - 0.2);
  });

  it("rides a moving platform", () => {
    const w = flat();
    const deck = w.add({ shape: box(3, 0.3, 3), kind: "kinematic", position: v(0, 1, 0), velocity: v(1.5, 0, 0) });
    const c = new CharacterController(w, { position: v(0, 1.15, 0) });
    run(w, 2);
    expect(c.grounded).toBe(true);
    expect(c.body.position.x).toBeCloseTo(deck.position.x, 0);
  });
});

describe("gravity fields", () => {
  const a = planet(v(0, 0, 0), 3, 9, 12, "A");
  const b = planet(v(14, 0, 0), 2, 7, 9, "B");

  it("pulls toward each planet with inverse square falloff and fades at its range", () => {
    const g = gravityAt([a], v(0, 3, 0));
    expect(g.y).toBeCloseTo(-9, 5);
    expect(gravityAt([a], v(0, 6, 0)).length()).toBeCloseTo(9 / 4, 5);
    expect(gravityAt([a], v(0, 12.5, 0)).length()).toBe(0);
  });

  it("hands off between planets and fades a room field at its walls", () => {
    expect(dominantField([a, b], v(4, 0, 0))).toBe(0);
    expect(dominantField([a, b], v(11, 0, 0))).toBe(1);
    expect(dominantField([a, b], v(40, 0, 0))).toBe(-1);
  });

  it("solves a launch that lands on the target", () => {
    const fields = [a, b];
    const from = v(0, 3.1, 0);
    const to = v(14, 2.1, 0);
    const vel = solveLaunch(fields, from, to, 1.6);
    expect(flight(fields, from, vel, 1.6, 1 / 120).distanceTo(to)).toBeLessThan(0.01);
  });

  it("stands a character on a planet, walks it around and hops it to another", () => {
    const fields = [a, b];
    const w = new World({ gravity: fields });
    w.add({ shape: sphere(3), kind: "static", position: v(0, 0, 0) });
    w.add({ shape: sphere(2), kind: "static", position: v(14, 0, 0) });
    const c = new CharacterController(w, { position: v(0, 3.4, 0) });
    run(w, 1);
    expect(c.grounded).toBe(true);
    c.input = { x: 0, z: 1, run: false, jump: false };
    run(w, 2.5);
    const r = c.feet.length();
    expect(r).toBeCloseTo(3, 0);
    expect(c.up.dot(c.feet.normalize())).toBeGreaterThan(0.98);
    c.input = { x: 0, z: 0, run: false, jump: false };
    run(w, 0.5);
    const from = c.body.position.clone();
    const to = v(14, 0, 0).add(v(0, 2 + c.ride, 0));
    c.launch(solveLaunch(fields, from, to, 1.8), 1.8);
    run(w, 2.6);
    expect(c.grounded).toBe(true);
    expect(c.feet.distanceTo(v(14, 0, 0))).toBeCloseTo(2, 0);
    expect(c.up.dot(c.feet.sub(v(14, 0, 0)).normalize())).toBeGreaterThan(0.97);
  });
});
