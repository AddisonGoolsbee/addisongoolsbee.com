import { describe, expect, it } from "vitest";
import { IcosahedronGeometry, Vector3 } from "three";
import { CHARACTER, CharacterController, TriMesh, World, box, sphere, zone, type Zone } from "../../src/engine/physics3d";

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const G = 13;

const still = { x: 0, z: 0, run: false, jump: false };
const ahead = { ...still, z: 1 };

function track(w: World, c: CharacterController, seconds: number, input = still) {
  let turn = 0;
  let air = 0;
  let airMax = 0;
  const up = c.up.clone();
  const view = c.view(0);
  let snap = 0;
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    c.input = { ...input };
    w.fixedStep();
    turn = Math.max(turn, up.angleTo(c.up));
    up.copy(c.up);
    const next = c.view(0);
    snap = Math.max(snap, view.angleTo(next));
    view.copy(next);
    air = c.grounded ? 0 : air + w.fixed;
    airMax = Math.max(airMax, air);
  }
  return { turn, snap, airMax };
}

function apex(w: World, c: CharacterController, center: Vector3, radius: number) {
  for (let i = 0; i < 60; i++) w.fixedStep();
  c.input = { ...still, jump: true };
  let top = 0;
  for (let i = 0; i < 120; i++) {
    w.fixedStep();
    c.input = { ...still };
    top = Math.max(top, c.feet.distanceTo(center) - radius);
  }
  return top;
}

function ball(radius: number, g = G, range = 10) {
  const w = new World({ gravity: [zone.sphere(v(0, 0, 0), radius, { g, range })] });
  w.add({ shape: sphere(radius), kind: "static", position: v(0, 0, 0) });
  return w;
}

describe("walking in gravity zones", () => {
  it("walks all the way round a small planet, up turning with the ground and the view never snapping", () => {
    const R = 4;
    const w = ball(R);
    const c = new CharacterController(w, { position: v(0, R, 0), forward: v(0, 0, -1) });
    track(w, c, 0.5);
    const lap = (2 * Math.PI * R) / CHARACTER.speed;
    const start = c.feet.clone();
    const last = start.clone();
    let round = 0;
    let far = 0;
    let worst = 1;
    let r = { turn: 0, snap: 0, airMax: 0 };
    for (let k = 0; round < 2 * Math.PI && k < 40; k++) {
      const t = track(w, c, lap / 16, ahead);
      r = { turn: Math.max(r.turn, t.turn), snap: Math.max(r.snap, t.snap), airMax: Math.max(r.airMax, t.airMax) };
      round += last.angleTo(c.feet);
      last.copy(c.feet);
      far = Math.max(far, c.feet.distanceTo(start));
      worst = Math.min(worst, c.up.dot(c.feet.clone().normalize()));
    }
    expect(round).toBeGreaterThan(2 * Math.PI);
    expect(far).toBeGreaterThan(2 * R - 0.5);
    expect(c.feet.distanceTo(start)).toBeLessThan(1.5);
    expect(worst).toBeGreaterThan(0.97);
    expect(r.airMax).toBeLessThan(0.1);
    expect(r.snap).toBeLessThan(0.05);
  });

  it("walks over a cube's edge onto the next face without a snap", () => {
    const H = 4;
    const w = new World({ gravity: [zone.box(v(0, 0, 0), v(H, H, H), { g: G, range: 5, round: 1.2 })] });
    w.add({ shape: box(H * 2, H * 2, H * 2), kind: "static", position: v(0, 0, 0) });
    const c = new CharacterController(w, { position: v(0, H, 0), forward: v(1, 0, 0) });
    track(w, c, 0.5);
    const r = track(w, c, 2, ahead);
    track(w, c, 0.5);
    expect(c.grounded).toBe(true);
    expect(c.feet.x).toBeCloseTo(H, 0);
    expect(c.feet.y).toBeLessThan(H - 0.5);
    expect(c.up.dot(v(1, 0, 0))).toBeGreaterThan(0.99);
    expect(r.turn).toBeLessThan(0.2);
    expect(r.snap).toBeLessThan(0.2);
    expect(r.airMax).toBeLessThan(0.25);
  });

  it("walks on the inside of a hollow planet, pushed out against its shell", () => {
    const R = 9;
    const w = new World({ gravity: [zone.shell(v(0, 0, 0), R, { g: G })] });
    w.addMesh(TriMesh.fromGeometry(new IcosahedronGeometry(R, 4), undefined, { cell: 2 }));
    const c = new CharacterController(w, { position: v(0, -R + 0.25, 0), up: v(0, 1, 0), forward: v(0, 0, -1) });
    const settle = track(w, c, 1);
    expect(c.grounded).toBe(true);
    expect(settle.airMax).toBeLessThan(0.6);
    const t = track(w, c, (Math.PI * R) / 2 / CHARACTER.speed, ahead);
    expect(c.grounded).toBe(true);
    expect(c.feet.length()).toBeGreaterThan(R - 0.4);
    expect(c.up.dot(c.feet.clone().normalize().negate())).toBeGreaterThan(0.97);
    expect(c.feet.y).toBeGreaterThan(-R * 0.9);
    expect(t.snap).toBeLessThan(0.05);
  });

  it("jumps from one planet's pull into a neighbour's and lands on it, up turning a little each tick", () => {
    const zones: Zone[] = [zone.sphere(v(0, 0, 0), 3, { g: 9.8, range: 6 }), zone.sphere(v(0, 8.5, 0), 2, { g: 9.8, range: 6 })];
    const w = new World({ gravity: zones });
    w.add({ shape: sphere(3), kind: "static", position: v(0, 0, 0) });
    w.add({ shape: sphere(2), kind: "static", position: v(0, 8.5, 0) });
    const c = new CharacterController(w, { position: v(0, 3, 0), forward: v(0, 0, -1) });
    track(w, c, 0.5);
    c.input = { ...still, jump: true };
    w.fixedStep();
    const r = track(w, c, 2.5);
    expect(c.grounded).toBe(true);
    expect(c.feet.distanceTo(v(0, 8.5, 0))).toBeCloseTo(2, 0);
    expect(c.up.dot(v(0, -1, 0))).toBeGreaterThan(0.99);
    expect(r.turn).toBeLessThan(Math.PI * 0.13);
    expect(r.turn).toBeGreaterThan(Math.PI * 0.1);
  });

  it("jumps the same height on a small planet and a big one with the same g", () => {
    const small = ball(3);
    const cs = new CharacterController(small, { position: v(0, 3, 0) });
    const big = ball(30);
    const cb = new CharacterController(big, { position: v(0, 30, 0) });
    const hs = apex(small, cs, v(0, 0, 0), 3);
    const hb = apex(big, cb, v(0, 0, 0), 30);
    const expected = CHARACTER.jump ** 2 / (2 * G);
    expect(hs).toBeCloseTo(hb, 1);
    expect(hb).toBeGreaterThan(expected * 0.9);
    expect(hb).toBeLessThan(expected * 1.15);
  });

  it("drifts on with no pull outside every zone", () => {
    const w = new World({ gravity: [zone.sphere(v(0, 0, 0), 3, { g: G, range: 2 })] });
    const c = new CharacterController(w, { position: v(0, 8, 0) });
    c.body.velocity.set(1, 0.5, 0);
    track(w, c, 1);
    expect(c.body.velocity.x).toBeCloseTo(1, 3);
    expect(c.body.velocity.y).toBeCloseTo(0.5, 3);
    expect(c.up.dot(v(0, 1, 0))).toBeCloseTo(1, 5);
  });

  it("rolls the view over smoothly when a switch flips gravity straight round", () => {
    const flip = zone.plane(v(0, -G, 0));
    const w = new World({ gravity: [flip] });
    const c = new CharacterController(w, { position: v(0, 0, 0) });
    flip.down.set(0, 1, 0);
    const r = track(w, c, 1);
    expect(c.up.dot(v(0, -1, 0))).toBeGreaterThan(0.99);
    expect(r.turn).toBeLessThan(Math.PI * 0.13);
  });
});
