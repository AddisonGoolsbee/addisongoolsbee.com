import { describe, expect, it } from "vitest";
import { Group, Vector3 } from "three";
import { CharacterController, GRAB, Moves, World, flight, solveLaunch, type MoveInput } from "../../src/engine/physics3d";
import { Look } from "../../src/engine/look";
import type { Interact } from "../../src/engine/interact";
import { createKit } from "../../src/worlds/galaxy/kit/art";
import { on, lift } from "../../src/worlds/galaxy/kit/place";
import { createRuntime } from "../../src/worlds/galaxy/kit/runtime";
import { PLAYER } from "../../src/worlds/galaxy/game";
import { PLANETS } from "../../src/worlds/galaxy/planets";
import { BEAT, LODE } from "../../src/worlds/galaxy/planets/lodestone";
import { TOWER } from "../../src/worlds/galaxy/planets/tick";
import { offset } from "../../src/worlds/galaxy/planets/tick-gate";
import { LODESTONE, TICK } from "../../src/worlds/galaxy/layout";

function setup() {
  const world = new World({ gravity: [] });
  const character = new CharacterController(world, { position: new Vector3(0, 6, 0), ...PLAYER });
  const moves = new Moves(character);
  const interact = { register: () => () => undefined } as unknown as Interact;
  const lit = new Set<string>();
  const runtime = createRuntime({
    world,
    scene: new Group(),
    kit: createKit(),
    reduced: false,
    character,
    moves,
    interact,
    look: new Look(),
    planets: PLANETS,
    lit,
    glints: new Set(),
    grab: () => undefined,
    onLit: () => undefined,
    onGlint: () => undefined,
    onFly: () => undefined,
    onPetal: () => undefined,
    onNote: () => undefined,
    pieces: new Set(),
    sees: () => true,
    onPiece: () => undefined,
    onDie: () => undefined,
  });
  return { world, character, moves, runtime, lit };
}

type S = ReturnType<typeof setup>;
const idle: MoveInput = { x: 0, z: 0, run: false, jump: false, crouch: false };

const run = (s: S, seconds: number, input: Partial<MoveInput> = {}) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    s.character.input = { ...idle, ...input };
    s.moves.input(s.character.input);
    s.world.fixedStep();
  }
};

const pound = (s: S) => {
  run(s, 0.4);
  run(s, 0.2, { jump: true });
  run(s, 1 / 60, { crouch: true });
  run(s, 0.8);
};

const steer = (s: S, goal: Vector3, extra: Partial<MoveInput> = {}) => {
  const w = goal.clone().sub(s.character.feet).projectOnPlane(s.character.up);
  const fwd = s.character.heading();
  const right = new Vector3().crossVectors(fwd, s.character.up);
  w.normalize().multiplyScalar(Math.min(1, w.length() / 1.2));
  run(s, 1 / 60, { z: w.dot(fwd), x: w.dot(right), ...extra });
};

const flag = (s: S, key: string) => s.runtime.status()[key];
const until = (s: S, at: number) => run(s, Math.max(0, at - s.runtime.t));

describe("the dark region", () => {
  it("holds you to a glowing lodestone and lets go when it dims", () => {
    const s = setup();
    const a = LODE.a;
    const pebbles = s.world.bodies.filter((b) => b.name === "lodestone-pebble");
    const under = a.up.clone().negate().applyAxisAngle(LODE.tower.clone().cross(a.up).normalize(), 0.7);
    s.runtime.land(on(a.center, a.radius, under));
    run(s, 1.5);
    expect(flag(s, "lodestoneA")).toBe(true);
    expect(s.character.grounded).toBe(true);
    expect(s.character.feet.distanceTo(a.center)).toBeLessThan(a.radius + 0.25);
    for (const p of pebbles) expect(p.position.distanceTo(a.center)).toBeLessThan(a.radius + 0.5);
    until(s, BEAT.on + 2);
    expect(flag(s, "lodestoneA")).toBe(false);
    expect(s.character.grounded).toBe(true);
    expect(s.character.feet.distanceTo(LODESTONE.center)).toBeLessThan(LODESTONE.radius + 0.25);
    for (const p of pebbles) expect(p.position.distanceTo(LODESTONE.center)).toBeLessThan(LODESTONE.radius + 0.5);
    until(s, BEAT.period + 1.5);
    expect(s.character.feet.distanceTo(a.center)).toBeLessThan(a.radius + 0.25);
  });

  it("calls each lodestone with a pound on its stud, up to the anvil's lamp", () => {
    const s = setup();
    const { b, anvil, tower } = LODE;
    s.runtime.land(lift(LODE.ground, 0.16));
    pound(s);
    expect(flag(s, "lodestoneB")).toBe(true);

    s.runtime.land(on(LODESTONE.center, LODESTONE.radius, tower));
    run(s, 1);
    expect(s.character.feet.distanceTo(LODESTONE.center)).toBeLessThan(LODESTONE.radius + 0.25);
    run(s, 1 / 60, { jump: true });
    run(s, 2);
    expect(s.character.grounded).toBe(true);
    expect(s.character.feet.distanceTo(b.center)).toBeLessThan(b.radius + 0.25);

    s.runtime.land(lift(on(b.center, b.radius, tower), 0.16));
    pound(s);
    expect(flag(s, "lodestoneB")).toBe(false);
    expect(flag(s, "lodestoneAnvil")).toBe(true);
    run(s, 3);
    expect(s.character.grounded).toBe(true);
    expect(s.character.feet.distanceTo(anvil.center)).toBeLessThan(anvil.radius + 0.25);

    const lamp = s.runtime.beacons.find((x) => x.id === "lodestone")!;
    s.runtime.land(lamp.spot);
    run(s, 0.5);
    expect(s.lit.has("lodestone")).toBe(true);
    expect(s.character.feet.distanceTo(anvil.center)).toBeLessThan(anvil.radius + 0.25);

    s.runtime.land(lift(on(anvil.center, anvil.radius, LODE.off), 0.16));
    pound(s);
    expect(flag(s, "lodestoneAnvil")).toBe(false);
  });

  it("opens Tick's stairs for their window when the switch is pounded, then takes them away", () => {
    const s = setup();
    const stairs = () => s.world.bodies.filter((b) => b.name?.startsWith("tick-stair"));
    expect(stairs()).toHaveLength(0);
    s.runtime.land(lift(TOWER.button, 0.16));
    pound(s);
    const opened = s.runtime.t;
    expect(flag(s, "tickStairs")).toBe(true);
    expect(stairs()).toHaveLength(TOWER.stairs.length);
    until(s, opened + TOWER.window.stairs - 1.6);
    expect(flag(s, "tickStairs")).toBe(true);
    until(s, opened + TOWER.window.stairs);
    expect(flag(s, "tickStairs")).toBe(false);
    expect(stairs()).toHaveLength(0);
  });

  it("lets a stair-climber reach the ledge with plain jumps", () => {
    const steps = [{ at: TOWER.button.at, up: TOWER.button.up }, ...TOWER.stairs, TOWER.ledge];
    for (let i = 1; i < steps.length; i++) {
      const d = steps[i].at.clone().sub(steps[i - 1].at);
      const rise = d.dot(steps[i - 1].up);
      expect(rise).toBeGreaterThan(1);
      expect(rise).toBeLessThan(1.6);
      expect(d.projectOnPlane(steps[i - 1].up).length()).toBeLessThan(2.6);
    }
  });

  it("keeps the bridge up while a thrown tiny planet sits in the cup", () => {
    const s = setup();
    const bridge = () => s.world.bodies.filter((b) => b.name?.startsWith("tick-bridge"));
    const tiny = s.world.bodies.filter((b) => b.name === "tiny-planet")[0];
    const cup = TOWER.cup;
    const hand = offset(cup, 2.6, -1.0, 0.4);
    const target = cup.at.clone().addScaledVector(cup.up, 0.32);
    const v = solveLaunch(s.world.fields, hand, target, 1.1);
    expect(v.length()).toBeLessThan((GRAB.throwSpeed * GRAB.arm) / (GRAB.arm + tiny.mass));
    tiny.teleport(hand);
    tiny.velocity.copy(v);
    run(s, 2.5);
    expect(flag(s, "tickBridge")).toBe(true);
    expect(bridge()).toHaveLength(TOWER.bridge.length);
    run(s, 10);
    expect(flag(s, "tickBridge")).toBe(true);
    tiny.teleport(on(TICK.center, TICK.radius, TOWER.axis.clone().negate()).at.clone().addScaledVector(TOWER.axis, -0.4));
    run(s, TOWER.window.bridge + 0.5);
    expect(flag(s, "tickBridge")).toBe(false);
    expect(bridge()).toHaveLength(0);
  });

  it("takes more than a plain jump to step from the bridge up to the chimney", () => {
    const tries = (["plain", "spin", "flip"] as const).map((move) => {
      const s = setup();
      const tiny = s.world.bodies.filter((b) => b.name === "tiny-planet")[0];
      tiny.teleport(TOWER.cup.at.clone().addScaledVector(TOWER.cup.up, 0.4));
      const from = TOWER.bridge[1];
      const goal = TOWER.floor.at;
      const ahead = goal.clone().sub(from.at).projectOnPlane(from.up).normalize();
      s.runtime.land({ at: from.at.clone().addScaledVector(ahead, move === "flip" ? 0.3 : -0.5), up: from.up.clone() });
      if (move === "flip") s.character.forward.copy(ahead).negate();
      run(s, 0.5);
      expect(flag(s, "tickBridge")).toBe(true);
      if (move === "flip") {
        run(s, 2 / 60, { crouch: true });
        run(s, 0.5, { crouch: true, jump: true });
      }
      for (let i = 0; i < 36; i++) steer(s, goal, { jump: true });
      if (move === "spin") {
        steer(s, goal);
        steer(s, goal, { jump: true });
      }
      for (let i = 0; i < 120; i++) steer(s, goal);
      return s.character.grounded && s.character.feet.distanceTo(goal) < 1.5;
    });
    expect(tries).toEqual([false, true, true]);
  });

  it("climbs the chimney to the mastery lamp by kicking wall to wall", () => {
    const s = setup();
    const f = TOWER.floor;
    const across = new Vector3(1, 0, 0).applyQuaternion(f.q);
    s.runtime.land({ at: offset(f, 0.3, 0, 0), up: f.up.clone() });
    run(s, 0.5);
    let side = -1;
    let last = -1;
    const lean = () => {
      const fwd = s.character.heading();
      const right = new Vector3().crossVectors(fwd, s.character.up);
      return { z: across.dot(fwd) * side, x: across.dot(right) * side };
    };
    for (let i = 0; i < 20; i++) run(s, 1 / 60, lean());
    for (let i = 0; i < 12; i++) run(s, 1 / 60, { ...lean(), jump: true });
    const kicks: number[] = [];
    for (let i = 0; i < 240 && !s.lit.has("tick"); i++) {
      const wall = s.world.contacts(s.character.body).some((m) => Math.abs(m.normal.dot(s.character.up)) < 0.35);
      const kick = !s.character.grounded && wall && s.runtime.t - last > 0.25;
      if (kick) {
        last = s.runtime.t;
        side = -side;
        kicks.push(last);
      }
      if (s.character.feet.sub(f.at).dot(f.up) > 4.5) side = 1;
      run(s, 1 / 60, { ...lean(), jump: kick });
    }
    expect(kicks.length).toBeGreaterThan(1);
    expect(s.lit.has("tick")).toBe(true);
  });

  it("raises the practice step while you or a tiny planet weigh down its plate", () => {
    const s = setup();
    s.runtime.land(TOWER.pad);
    run(s, 0.5);
    expect(flag(s, "tickStep")).toBe(true);
    s.runtime.land(on(TICK.center, TICK.radius, TOWER.axis));
    run(s, TOWER.window.practice + 0.3);
    expect(flag(s, "tickStep")).toBe(false);
    const tiny = s.world.bodies.filter((b) => b.name === "tiny-planet")[0];
    tiny.teleport(TOWER.pad.at.clone().addScaledVector(TOWER.pad.up, 0.4));
    run(s, 1);
    expect(flag(s, "tickStep")).toBe(true);
  });

  it("flies the dark route's blooms to where they say", () => {
    const s = setup();
    const ids = ["inkwell-on", "lodestone-home", "lodestone-on", "tick-home", "tick-wick"];
    const misses: string[] = [];
    for (const id of ids) {
      const b = s.runtime.blooms.find((x) => x.id === id);
      if (!b) {
        misses.push(`${id}: missing`);
        continue;
      }
      s.runtime.last = b.planet;
      s.runtime.land(b.pad);
      run(s, 0.4);
      const from = s.character.body.position.clone();
      s.runtime.fly(b, from);
      const to = s.runtime.spotOf(b.to);
      const v = s.character.body.velocity.clone();
      const time = s.runtime.flying?.time ?? 0;
      const h = s.world.fixed / s.world.substeps;
      const late = flight(s.world.fields, from, v, time, h).sub(flight(s.world.fields, from, v, time - 0.15, h)).normalize();
      if (v.clone().normalize().dot(b.pad.up) < 0.3) misses.push(`${id}: leaves below the horizon`);
      if (-late.dot(to.up) < 0.25) misses.push(`${id}: skims in sideways`);
      run(s, time + 1);
      const off = s.character.feet.distanceTo(to.at);
      if (s.runtime.current !== to.planet || !s.character.grounded || off > 1.5) misses.push(`${id}: ${s.runtime.current} ${s.character.grounded} ${off.toFixed(1)}`);
    }
    expect(misses).toEqual([]);
  });
});
