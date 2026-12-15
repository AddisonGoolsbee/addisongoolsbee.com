import { Group, Vector3 } from "three";
import { CharacterController, Moves, World, type MoveInput } from "../../src/engine/physics3d";
import { Look } from "../../src/engine/look";
import type { Interact } from "../../src/engine/interact";
import { createKit } from "../../src/worlds/galaxy/kit/art";
import { createRuntime } from "../../src/worlds/galaxy/kit/runtime";
import type { Spot } from "../../src/worlds/galaxy/kit/types";
import { PLAYER } from "../../src/worlds/galaxy/game";
import { PLANETS } from "../../src/worlds/galaxy/planets";

export function setup(reduced = false) {
  const world = new World({ gravity: [] });
  const character = new CharacterController(world, { position: new Vector3(0, 6, 0), ...PLAYER });
  const moves = new Moves(character);
  const interact = { register: () => () => undefined } as unknown as Interact;
  const lit = new Set<string>();
  const glints = new Set<string>();
  const notes: string[] = [];
  const scene = new Group();
  const runtime = createRuntime({
    world,
    scene,
    kit: createKit(),
    reduced,
    character,
    moves,
    interact,
    look: new Look(),
    planets: PLANETS,
    lit,
    glints,
    grab: () => undefined,
    reaches: () => true,
    onLit: () => undefined,
    onGlint: () => undefined,
    onFly: () => undefined,
    onPetal: () => undefined,
    onNote: (e) => notes.push(e),
    pieces: new Set(),
    sees: () => true,
    onPiece: () => undefined,
    onDie: () => undefined,
  });
  return { world, character, moves, runtime, lit, glints, notes, scene };
}

export type S = ReturnType<typeof setup>;
export const idle: MoveInput = { x: 0, z: 0, run: false, jump: false, crouch: false };

export function tick(s: S, input: Partial<MoveInput> = {}) {
  s.character.input = { ...idle, ...input };
  s.moves.input(s.character.input);
  s.world.fixedStep();
}

export const run = (s: S, seconds: number, input: Partial<MoveInput> = {}) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) tick(s, input);
};

export const until = (s: S, at: number) => run(s, Math.max(0, at - s.runtime.t));

export const waitFor = (s: S, ok: () => boolean, seconds: number, input: Partial<MoveInput> = {}) => {
  for (let i = 0; i < seconds * 60; i++) {
    if (ok()) return true;
    tick(s, input);
  }
  return ok();
};

export const stand = (s: S, planet: string, spot: Spot, settle = 0.5) => {
  s.runtime.last = planet;
  s.runtime.land(spot);
  run(s, settle);
};

export const flag = (s: S, key: string) => s.runtime.status()[key];

export function wish(s: S, goal: Vector3) {
  const w = goal.clone().sub(s.character.feet).projectOnPlane(s.character.up);
  const fwd = s.character.heading();
  const right = new Vector3().crossVectors(fwd, s.character.up);
  const len = w.length();
  const dist = goal.distanceTo(s.character.feet);
  if (len < 0.3 * dist && dist > 1) return { x: 0, z: 1 };
  if (len < 1e-4) return { x: 0, z: 0 };
  w.multiplyScalar(Math.min(1, dist / 1.2) / len);
  return { z: w.dot(fwd), x: w.dot(right) };
}

export function face(s: S, goal: Vector3) {
  const c = s.character;
  const d = goal.clone().sub(c.body.position).projectOnPlane(c.up);
  if (d.lengthSq() < 1e-6) return;
  d.normalize();
  c.yaw = Math.atan2(c.forward.clone().cross(d).dot(c.up), c.forward.dot(d));
}

export function walk(s: S, goal: Vector3, within = 0.5, seconds = 6, extra: Partial<MoveInput> = {}) {
  for (let i = 0; i < seconds * 60; i++) {
    if (s.character.grounded && goal.distanceTo(s.character.feet) < within) return true;
    if (s.runtime.dying) return false;
    tick(s, { ...wish(s, goal), ...extra });
  }
  return false;
}

export function leap(s: S, goal: Vector3, o: { high?: boolean; seconds?: number; steer?: boolean; hold?: number } = {}) {
  face(s, goal);
  const steer = () => (o.steer === false ? {} : wish(s, goal));
  if (o.high) {
    run(s, 3 / 60, { crouch: true });
    run(s, 0.1, { crouch: true, jump: true });
  } else for (let i = 0; i < Math.round((o.hold ?? 0.1) * 60); i++) tick(s, { jump: true, ...steer() });
  let away = false;
  for (let i = 0; i < (o.seconds ?? 3) * 60; i++) {
    if (!s.character.grounded) away = true;
    if (away && s.character.grounded) return true;
    if (s.runtime.dying) return false;
    tick(s, steer());
  }
  return s.character.grounded;
}

export const pound = (s: S) => {
  run(s, 0.4);
  run(s, 0.2, { jump: true });
  run(s, 1 / 60, { crouch: true });
  run(s, 0.8);
};

export const near = (s: S, p: Vector3, radius: number, slack = 0.3) => s.character.feet.distanceTo(p) < radius + slack;
