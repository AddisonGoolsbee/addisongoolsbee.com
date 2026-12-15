import { describe, expect, it } from "vitest";
import { Quaternion, Vector3 } from "three";
import { Grabber, createArc, trace, type Body } from "../../src/engine/physics3d";
import type { Spot } from "../../src/worlds/galaxy/kit/types";
import { CLOCK, TOWER } from "../../src/worlds/galaxy/planets/tick";
import { THROW, createThrowAim } from "../../src/worlds/galaxy/throw";
import { face, flag, run, setup, stand, type S } from "./galaxy-c-kit";

const cup = TOWER.wallPlate;
const inv = cup.q.clone().invert();
const onPlate = (p: Vector3) => {
  const l = p.clone().sub(cup.at).applyQuaternion(inv);
  return Math.abs(l.x) < CLOCK.plate && Math.abs(l.z) < CLOCK.plate && l.y > -0.05 && l.y < 0.9;
};

function holder(s: S) {
  const grabber = new Grabber(s.world, s.character.body);
  const view = new Quaternion();
  const hand = { grabber, pitch: 0, yaw: 0, at: new Vector3(), cam: new Vector3(), dir: new Vector3() };
  const sight = () => {
    const c = s.character;
    c.yaw = hand.yaw;
    c.view(hand.pitch, view);
    hand.dir.set(0, 0, -1).applyQuaternion(view);
    const eye = c.eye(1);
    hand.cam.copy(eye).addScaledVector(c.up, -0.25).addScaledVector(new Vector3(0, 0, 1).applyQuaternion(view), 5.4 * (1 - 0.4 * Math.max(0, hand.pitch)));
    hand.at.copy(hand.cam).addScaledVector(hand.dir, Math.max(0, eye.clone().sub(hand.cam).dot(hand.dir)));
  };
  s.world.onStep(() => {
    if (!grabber.held) return;
    sight();
    grabber.aim(hand.at, hand.dir);
  });
  const take = (b: Body) => {
    sight();
    b.teleport(hand.at.clone().addScaledVector(hand.dir, 0.9));
    expect(grabber.grab(b, b.position.clone(), hand.at)).toBe(true);
    run(s, 40 / 60);
    sight();
  };
  return Object.assign(hand, { sight, take });
}

const tinyOf = (s: S) => s.world.bodies.filter((b) => b.name === "tiny-planet")[0];
const filterFor = (s: S, body: Body) => (b: Body) => b !== body && b !== s.character.body && b !== s.character.legs && !b.held;

function horizontal(spot: Spot) {
  const d = cup.at.clone().sub(spot.at);
  const v = d.dot(spot.up);
  return Math.sqrt(d.lengthSq() - v * v);
}

function spotOut(distance: number, az: number) {
  let lo = 0.3;
  let hi = 1.6;
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (horizontal(TOWER.frame.spot(m, az)) < distance) lo = m;
    else hi = m;
  }
  return TOWER.frame.spot(lo, az);
}

const RAD = Math.PI / 180;

function point(s: S, hand: ReturnType<typeof holder>, yaw: number, pitch: number) {
  const c = s.character;
  const d = new Vector3();
  const flat = new Vector3();
  for (let i = 0; i < 12; i++) {
    hand.sight();
    d.subVectors(cup.at, hand.cam);
    flat.copy(d).projectOnPlane(c.up);
    hand.yaw = Math.atan2(c.forward.clone().cross(flat).dot(c.up), c.forward.dot(flat)) + yaw * RAD;
    hand.pitch = Math.atan2(d.dot(c.up), flat.length()) + pitch * RAD;
  }
  hand.sight();
  return hand.dir.angleTo(d.subVectors(cup.at, hand.cam)) / RAD;
}

function ready(s: S, hand: ReturnType<typeof holder>, spot: Spot, pitch: number, yaw = 0) {
  stand(s, "tick", spot, 0.4);
  face(s, cup.at);
  point(s, hand, yaw, pitch);
  const tiny = tinyOf(s);
  hand.take(tiny);
  return { tiny, off: point(s, hand, yaw, pitch) };
}

function firstTouch(s: S, body: Body, seconds: number) {
  const h = s.world.fixed / s.world.substeps;
  const p = body.position.clone();
  const v = body.velocity.clone();
  let at: Vector3 | null = null;
  const off = s.world.onStepEnd(() => {
    if (at) return;
    for (let i = 0; i < s.world.substeps; i++) {
      v.addScaledVector(s.world.gravityAt(p), h * body.gravityScale).multiplyScalar(1 / (1 + h * body.linearDamping));
      p.addScaledVector(v, h);
    }
    if (body.position.distanceTo(p) > 0.01) at = body.position.clone();
    p.copy(body.position);
    v.copy(body.velocity);
  });
  run(s, seconds);
  off();
  return at as Vector3 | null;
}

describe("throw arc", () => {
  it("predicts where a real throw first touches down, free on the ground and the tower and locked into the cup", () => {
    const s = setup();
    const hand = holder(s);
    const misses: number[] = [];
    for (const [distance, az, up] of [
      [7, 0, 0],
      [7, 0, 20],
      [6, 0.25, 15],
      [4, -0.25, 10],
      [8, 0, 5],
      [5, 0, 0],
    ]) {
      const { tiny } = ready(s, hand, spotOut(distance, az), up);
      const v = hand.grabber.launch(hand.dir, s.character.up);
      const arc = trace(s.world, tiny, tiny.position, v, createArc(), filterFor(s, tiny));
      expect(arc.landed, `${distance} m ${up} deg`).toBe(true);
      const center = arc.points[arc.count - 1].clone();
      hand.grabber.throw(hand.dir, s.character.up, v);
      const hit = firstTouch(s, tiny, arc.time + 0.5);
      expect(hit, `${distance} m ${up} deg`).not.toBeNull();
      misses.push(hit!.distanceTo(center));
    }
    const aim = createThrowAim(s.world, s.character, hand.grabber, [{ at: cup.at, up: cup.up, radius: CLOCK.plate - 0.3 }]);
    for (const [distance, az] of [
      [4, 0],
      [6, 0.25],
      [8, -0.25],
    ]) {
      const { tiny } = ready(s, hand, spotOut(distance, az), 0);
      const v = aim.plan(hand.cam, hand.dir, hand.dir, s.character.up)!.clone();
      expect(aim.locked).not.toBeNull();
      const center = aim.arc.points[aim.arc.count - 1].clone();
      hand.grabber.throw(hand.dir, s.character.up, v);
      const hit = firstTouch(s, tiny, aim.arc.time + 0.5);
      misses.push(hit!.distanceTo(center));
    }
    console.log(`arc vs real landing, m: ${misses.map((m) => m.toFixed(3)).join(" ")}`);
    expect(Math.max(...misses)).toBeLessThan(0.1);
  });
});

describe("throw lock on Tick's gallery cup", () => {
  const spots: [number, number][] = [];
  for (const distance of [4, 5, 6, 7, 8]) for (const az of [0, 0.25, -0.25]) spots.push([distance, az]);

  it("lands a throw aimed at the cup in the cup from 4 to 8 m out, straight on and to either side, within 1.25x the throw speed", () => {
    const s = setup();
    const hand = holder(s);
    const aim = createThrowAim(s.world, s.character, hand.grabber, [{ at: cup.at, up: cup.up, radius: CLOCK.plate - 0.3 }]);
    const missed: string[] = [];
    let slowest = 0;
    for (const [distance, az] of spots) {
      for (const [pitch, yaw] of [
        [0, 0],
        [-5, 0],
        [5, 0],
        [0, 6],
        [0, -6],
      ]) {
        const { tiny } = ready(s, hand, spotOut(distance, az), pitch, yaw);
        const off = `${distance} m az ${az} pitch ${pitch} yaw ${yaw}`;
        const t0 = performance.now();
        const v = aim.plan(hand.cam, hand.dir, hand.dir, s.character.up)!.clone();
        slowest = Math.max(slowest, performance.now() - t0);
        if (!aim.locked) {
          missed.push(`${off} unlocked`);
          hand.grabber.release();
          continue;
        }
        expect(v.length()).toBeLessThanOrEqual(hand.grabber.speed(tiny) * THROW.boost + 1e-6);
        hand.grabber.throw(hand.dir, s.character.up, v);
        run(s, 3);
        if (!onPlate(tiny.position)) missed.push(off);
      }
    }
    console.log(`slowest plan ${slowest.toFixed(1)} ms`);
    expect(missed).toEqual([]);
  });

  it("opens the wall for the timed climb once a locked throw lands", () => {
    const s = setup();
    const hand = holder(s);
    const aim = createThrowAim(s.world, s.character, hand.grabber, [{ at: cup.at, up: cup.up, radius: CLOCK.plate - 0.3 }]);
    ready(s, hand, spotOut(6, 0), 0, 0);
    hand.grabber.throw(hand.dir, s.character.up, aim.plan(hand.cam, hand.dir, hand.dir, s.character.up)!.clone());
    run(s, 3);
    expect(flag(s, "tickWall")).toBe(true);
  });

  it("leaves a throw aimed more than 12 degrees off the cup alone, and it misses", () => {
    const s = setup();
    const hand = holder(s);
    const aim = createThrowAim(s.world, s.character, hand.grabber, [{ at: cup.at, up: cup.up, radius: CLOCK.plate - 0.3 }]);
    const landed: string[] = [];
    for (const [distance, az] of [
      [4, 0],
      [6, 0.25],
      [8, 0],
    ]) {
      for (const [yaw, pitch] of [
        [16, 0],
        [-16, 0],
        [0, -13],
        [0, 13],
        [11, 11],
        [-22, 0],
      ]) {
        const { tiny, off } = ready(s, hand, spotOut(distance, az), pitch, yaw);
        expect(off).toBeGreaterThan(12);
        const v = aim.plan(hand.cam, hand.dir, hand.dir, s.character.up)!.clone();
        expect(aim.locked, `${distance} m yaw ${yaw} pitch ${pitch}`).toBeNull();
        expect(v.distanceTo(hand.grabber.launch(hand.dir, s.character.up))).toBeLessThan(1e-6);
        hand.grabber.throw(hand.dir, s.character.up, v);
        run(s, 3);
        if (onPlate(tiny.position)) landed.push(`${distance} m yaw ${yaw} pitch ${pitch}`);
      }
    }
    expect(landed).toEqual([]);
  });

  it("registers only Tick's gallery cup as a throw target", () => {
    const s = setup();
    expect(s.runtime.throwTargets.map((t) => t.planet)).toEqual(["tick"]);
    expect(s.runtime.throwTargets[0].at.distanceTo(cup.at)).toBeLessThan(1e-6);
  });
});
