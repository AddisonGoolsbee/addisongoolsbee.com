import { Quaternion, Vector3 } from "three";
import { Grabber, arcWork, type Body } from "../../src/engine/physics3d";
import type { Spot } from "../../src/worlds/galaxy/kit/types";
import { CLOCK, TOWER } from "../../src/worlds/galaxy/planets/tick";
import { createThrowAim, type ThrowAim } from "../../src/worlds/galaxy/throw";
import { face, run, stand, type S } from "./galaxy-c-kit";

export const cup = TOWER.wallPlate;
const inv = cup.q.clone().invert();
export const onPlate = (p: Vector3) => {
  const l = p.clone().sub(cup.at).applyQuaternion(inv);
  return Math.abs(l.x) < CLOCK.plate && Math.abs(l.z) < CLOCK.plate && l.y > -0.05 && l.y < 0.9;
};

export function holder(s: S) {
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
    if (!grabber.grab(b, b.position.clone(), hand.at)) throw new Error("could not grab");
    run(s, 40 / 60);
    sight();
  };
  return Object.assign(hand, { sight, take });
}

export const tinyOf = (s: S) => s.world.bodies.filter((b) => b.name === "tiny-planet")[0];
export const plan = (aim: ThrowAim, hand: ReturnType<typeof holder>, s: S, on = true) => {
  aim.plan(on, hand.cam, hand.dir, hand.at, hand.at, s.character.up);
  return aim.velocity.clone();
};
export const cupTarget = [{ at: cup.at, up: cup.up, radius: CLOCK.plate - 0.3 }];
export const filterFor = (s: S, body: Body) => (b: Body) => b !== body && b !== s.character.body && b !== s.character.legs && !b.held;

export function horizontal(spot: Spot) {
  const d = cup.at.clone().sub(spot.at);
  const v = d.dot(spot.up);
  return Math.sqrt(d.lengthSq() - v * v);
}

export function spotOut(distance: number, az: number) {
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

export function point(s: S, hand: ReturnType<typeof holder>, yaw: number, pitch: number) {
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

export function ready(s: S, hand: ReturnType<typeof holder>, spot: Spot, pitch: number, yaw = 0) {
  stand(s, "tick", spot, 0.4);
  face(s, cup.at);
  point(s, hand, yaw, pitch);
  const tiny = tinyOf(s);
  hand.take(tiny);
  return { tiny, off: point(s, hand, yaw, pitch) };
}

export const step = (s: S, hand: ReturnType<typeof holder>, z: number) => {
  point(s, hand, 0, 0);
  s.character.input = { x: 0, z, run: false, jump: false, crouch: false };
  s.moves.input(s.character.input);
  s.world.fixedStep();
  hand.sight();
};

export const STEPS = { mean: 2400, peak: 16000 };

export function walkCost(s: S) {
  const hand = holder(s);
  const aim = createThrowAim(s.world, s.character, hand.grabber, cupTarget);
  const lines: string[] = [];
  let mean = 0;
  let peak = 0;
  for (const [from, z, label] of [
    [9.5, 1, "toward"],
    [3.5, -1, "away"],
  ] as [number, number, string][]) {
    ready(s, hand, spotOut(from, 0), 0);
    plan(aim, hand, s);
    const steps: number[] = [];
    let gold = 0;
    for (let f = 0; f < 240; f++) {
      const h = horizontal({ at: s.character.feet, up: s.character.up });
      if (z > 0 ? h < 3 : h > 10) break;
      step(s, hand, z);
      const before = arcWork.steps;
      plan(aim, hand, s);
      steps.push(arcWork.steps - before);
      if (aim.locked) gold++;
    }
    const avg = steps.reduce((a, b) => a + b, 0) / steps.length;
    mean = Math.max(mean, avg);
    peak = Math.max(peak, ...steps);
    lines.push(`${label}: ${steps.length} frames, avg ${avg.toFixed(0)} steps, max ${Math.max(...steps)} steps, gold ${gold}`);
    hand.grabber.release();
  }
  return { lines, mean, peak };
}
