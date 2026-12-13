import { Group, Vector3 } from "three";
import { CharacterController, Grabber, World, type ControllerOptions, type GravityField } from "../../src/engine/physics3d";
import type { Interact, Target } from "../../src/engine/interact";
import type { Host } from "../../src/hidden/kit";
import { isReached } from "../../src/hidden/reached";

export interface SimOptions {
  gravity: GravityField[];
  feet: Vector3;
  up?: Vector3;
  character?: Partial<Omit<ControllerOptions, "position">>;
  world?: World;
  build?: (world: World) => void;
  mount: (host: Host) => () => void;
  before?: (world: World, h: number) => void;
}

const flat = new Vector3();

export function sim(o: SimOptions) {
  const world = o.world ?? new World({ gravity: o.gravity });
  o.build?.(world);
  const scene = new Group();
  const character = new CharacterController(world, { ...o.character, position: o.feet, up: o.up });
  const grabber = new Grabber(world, character.body);
  const targets = new Map<string, Target>();
  const interact = {
    register(t: Target) {
      targets.set(t.id, t);
      return () => void targets.delete(t.id);
    },
  } as unknown as Interact;
  const host: Host = { scene, world, character, interact, grabber };
  const dispose = o.mount(host);
  let time = 0;
  const eye = new Vector3();

  const tick = () => {
    o.before?.(world, world.fixed);
    grabber.aim(character.eye(1, eye), dirOf());
    world.fixedStep();
    time += world.fixed;
    character.input.jump = false;
  };
  const dirOf = () => new Vector3(0, 0, -1).applyQuaternion(character.view(character.pitch));

  const face = (target: Vector3) => {
    const up = character.up;
    flat.copy(target).sub(character.feet).projectOnPlane(up);
    if (flat.lengthSq() < 1e-8) return;
    const fwd = character.forward.clone().projectOnPlane(up).normalize();
    const right = fwd.clone().cross(up).normalize();
    character.yaw = Math.atan2(-flat.dot(right), flat.dot(fwd));
  };

  const run = (seconds: number, input: Partial<CharacterController["input"]> = {}) => {
    const steps = Math.round(seconds / world.fixed);
    for (let i = 0; i < steps; i++) {
      Object.assign(character.input, { x: 0, z: 0, run: false, jump: false, crouch: false }, input);
      tick();
    }
  };

  const until = (seconds: number, done: () => boolean, input: () => Partial<CharacterController["input"]> = () => ({})) => {
    const steps = Math.round(seconds / world.fixed);
    for (let i = 0; i < steps; i++) {
      if (done()) return true;
      Object.assign(character.input, { x: 0, z: 0, run: false, jump: false, crouch: false }, input());
      tick();
    }
    return done();
  };

  const distance = (target: Vector3) => flat.copy(target).sub(character.feet).projectOnPlane(character.up).length();

  const walkTo = (target: Vector3, o2: { run?: boolean; crouch?: boolean; within?: number; seconds?: number; jump?: () => boolean } = {}) =>
    until(o2.seconds ?? 12, () => distance(target) < (o2.within ?? 0.2), () => {
      face(target);
      const d = distance(target);
      return { z: d < 0.5 ? Math.max(0.25, d / 0.5) : 1, run: o2.run, crouch: o2.crouch, jump: o2.jump?.() ?? false };
    });

  const jump = (seconds = 1.2, input: Partial<CharacterController["input"]> | (() => Partial<CharacterController["input"]>) = {}) => {
    const read = typeof input === "function" ? input : () => input;
    const t0 = time;
    until(seconds, () => false, () => ({ ...read(), jump: time - t0 < 0.05 }));
  };

  const hop = (target: Vector3, o2: { seconds?: number; run?: boolean; within?: number; delay?: number } = {}) => {
    const t0 = time;
    return until(o2.seconds ?? 3, () => time - t0 > 0.2 && character.grounded && Math.abs(character.body.velocity.dot(character.up)) < 0.3, () => {
      face(target);
      const d = distance(target);
      const steer = time - t0 >= (o2.delay ?? 0) && d > (o2.within ?? 0.15);
      return { jump: time - t0 < 0.05, z: steer ? Math.min(1, d) : 0, run: o2.run };
    });
  };

  const lookAt = (target: Vector3) => {
    face(target);
    const d = target.clone().sub(character.eye(1));
    const up = character.up;
    const vertical = d.dot(up);
    character.pitch = Math.atan2(vertical, d.clone().projectOnPlane(up).length());
  };

  const grab = (name: string) => {
    const b = world.bodies.find((x) => x.name === name);
    if (!b) throw new Error(`no body ${name}`);
    lookAt(b.position);
    return grabber.grab(b, b.position.clone(), character.eye(1, eye));
  };

  const throwAt = (target: Vector3) => {
    lookAt(target);
    tick();
    return grabber.throw(dirOf(), character.up);
  };

  const act = (id: string) => {
    const t = targets.get(id);
    if (!t) throw new Error(`no target ${id}`);
    t.act?.();
  };

  const body = (name: string) => {
    const b = world.bodies.find((x) => x.name === name);
    if (!b) throw new Error(`no body ${name}`);
    return b;
  };

  return {
    world,
    character,
    grabber,
    targets,
    run,
    until,
    walkTo,
    jump,
    hop,
    face,
    lookAt,
    grab,
    throwAt,
    act,
    body,
    distance,
    get time() {
      return time;
    },
    feet: () => character.feet,
    reached: (id: string) => isReached(id),
    dispose,
  };
}

export type Sim = ReturnType<typeof sim>;
