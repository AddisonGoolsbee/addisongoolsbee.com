// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Group, Quaternion, Vector3 } from "three";
import { CharacterController, Moves, World, type MoveInput } from "../../src/engine/physics3d";
import { Look } from "../../src/engine/look";
import type { Interact } from "../../src/engine/interact";
import { createKit } from "../../src/worlds/galaxy/kit/art";
import { createRuntime } from "../../src/worlds/galaxy/kit/runtime";
import type { Bloom } from "../../src/worlds/galaxy/kit/types";
import { PLAYER } from "../../src/worlds/galaxy/game";
import { EXITS, hops } from "../../src/worlds/galaxy/exits";
import { along, type Leg } from "../../src/worlds/galaxy/ride";
import { AWAY, SPIKES, THAW, cometAt, meltAt, spiked, thaw } from "../../src/worlds/galaxy/planets/thaw";
import { wick } from "../../src/worlds/galaxy/planets/wick";

const idle: MoveInput = { x: 0, z: 0, run: false, jump: false, crouch: false };
const MOON = EXITS.find((x) => x.id === "moon")!;
const REACH = THAW.shell + SPIKES.height;
const SPIKE = AWAY.clone().negate().applyAxisAngle(new Vector3(0, 1, 0).cross(AWAY).normalize(), (SPIKES.inner + SPIKES.outer) / 2);

function setup() {
  const world = new World({ gravity: [] });
  const character = new CharacterController(world, { position: new Vector3(0, 6, 0), ...PLAYER });
  const moves = new Moves(character);
  const deaths: { reason: string; t: number }[] = [];
  let leg: Leg | null = null;
  let legT = 0;
  const runtime = createRuntime({
    world,
    scene: new Group(),
    kit: createKit(),
    reduced: false,
    character,
    moves,
    interact: { register: () => () => undefined } as unknown as Interact,
    look: new Look(),
    planets: [wick, thaw],
    lit: new Set(),
    glints: new Set(),
    grab: () => undefined,
    reaches: () => true,
    onLit: () => undefined,
    onGlint: () => undefined,
    onFly: (b) => {
      if (b.id !== "wick-moon") return;
      const [hop] = hops(MOON, character.ride);
      const q = new Quaternion();
      leg = { from: character.body.position.clone(), v0: character.body.velocity.clone(), to: hop.to, v1: hop.v, time: hop.time, turn: [q, q], pitch: [0, 0] };
      legT = 0;
      character.launch(leg.v0, leg.time / 0.85 + 0.5);
      runtime.ride(() => (leg = null));
    },
    onPetal: () => undefined,
    onNote: () => undefined,
    pieces: new Set(),
    sees: () => true,
    onPiece: () => undefined,
    onDie: (reason) => deaths.push({ reason, t: runtime.t }),
  });
  const at = new Vector3();
  const next = new Vector3();
  world.onStep((h) => {
    if (!leg) return;
    if (legT >= leg.time) {
      leg = null;
      runtime.ride(null);
      return;
    }
    const s = legT / leg.time;
    legT = Math.min(leg.time, legT + h);
    character.body.position.copy(along(leg, s, at));
    character.body.velocity.copy(along(leg, legT / leg.time, next)).sub(at).divideScalar(h);
  });
  const tick = (input: Partial<MoveInput> = {}) => {
    character.input = { ...idle, ...input };
    moves.input(character.input);
    world.fixedStep();
  };
  const runTo = (t: number) => {
    while (runtime.t < t) tick();
  };
  return { world, character, runtime, deaths, tick, runTo, riding: () => !!leg };
}

type S = ReturnType<typeof setup>;

const icicleAt = (t: number) => cometAt(t).addScaledVector(SPIKE, THAW.shell + 1.5);

function pinIn(s: S) {
  s.world.onStep(() => {
    const p = icicleAt(s.runtime.t).addScaledVector(SPIKE, s.character.ride);
    s.character.body.position.copy(p);
    s.character.body.velocity.set(0, 0, 0);
  });
}

function moonRideThroughIcicles() {
  const s = setup();
  const pad = s.runtime.blooms.find((b) => b.id === "wick-moon")!.pad;
  const [hop] = hops(MOON, s.character.ride);
  const from = pad.at.clone().addScaledVector(pad.up, s.character.ride);
  const leg: Leg = { from, v0: pad.up.clone().multiplyScalar(PLAYER.jump), to: hop.to, v1: hop.v, time: hop.time, turn: [new Quaternion(), new Quaternion()], pitch: [0, 0] };
  const hits = (t0: number) => {
    for (let tau = 0; tau < leg.time; tau += 1 / 60) {
      const c = cometAt(t0 + tau);
      const feet = along(leg, tau / leg.time).addScaledVector(pad.up, -s.character.ride);
      const d = feet.clone().sub(c);
      if (!meltAt(c) && !meltAt(cometAt(t0 + tau - 3)) && spiked(d.clone().normalize()) && d.length() < REACH - 1) return true;
    }
    return false;
  };
  const run: number[] = [];
  for (let t0 = 2; t0 < THAW.period && (run.length === 0 || hits(t0)); t0 += 0.05) if (hits(t0)) run.push(t0);
  expect(run.length, "some Thaw phase puts its icicles on the moon ride").toBeGreaterThan(0);
  const t0 = run[Math.floor(run.length / 2)];
  s.runTo(t0 - 0.6);
  s.runtime.last = "wick";
  s.runtime.land(pad);
  s.runTo(t0);
  s.character.body.velocity.copy(pad.up).multiplyScalar(PLAYER.jump);
  s.runtime.fly(s.runtime.blooms.find((b) => b.id === "wick-moon")!, s.character.body.position.clone());
  expect(s.runtime.flying?.id).toBe("wick-moon");
  return s;
}

describe("bloom rides and hazards", () => {
  it("the Wick to moon ride crosses Thaw's frozen icicles without killing you", () => {
    const s = moonRideThroughIcicles();
    let closest = Infinity;
    for (let i = 0; i < 8 * 60 && s.riding(); i++) {
      s.tick();
      closest = Math.min(closest, s.character.feet.distanceTo(cometAt(s.runtime.t)));
    }
    expect(closest, "the ride passes inside the icicles").toBeLessThan(REACH);
    expect(s.deaths).toEqual([]);
  });

  it("icicles still kill a player who is not on a ride", () => {
    const s = setup();
    s.runTo(1);
    pinIn(s);
    for (let i = 0; i < 30 && !s.deaths.length; i++) s.tick();
    expect(s.deaths.length).toBe(1);
    expect(s.deaths[0].reason).toMatch(/icicles/);
  });

  it("hazards switch back on the step a bloom flight ends", () => {
    const s = setup();
    s.runTo(1);
    const bloom = s.runtime.blooms.find((b) => b.id === "wick-moon")! as Bloom;
    s.runtime.fly({ ...bloom, id: "test-flight", time: 1.5 }, icicleAt(s.runtime.t));
    pinIn(s);
    let ended = -1;
    for (let i = 0; i < 4 * 60 && !s.deaths.length; i++) {
      s.tick();
      if (ended < 0 && !s.runtime.flying) ended = s.runtime.t;
    }
    expect(ended).toBeGreaterThan(0);
    expect(s.deaths.length).toBe(1);
    expect(s.deaths[0].t - ended).toBeLessThan(1.5 / 60);
  });

  it("a departure ride keeps hazards off until it is told the ride is over", () => {
    const s = setup();
    s.runTo(1);
    pinIn(s);
    s.runtime.ride(() => undefined);
    for (let i = 0; i < 60; i++) s.tick();
    expect(s.deaths).toEqual([]);
    s.runtime.ride(null);
    for (let i = 0; i < 30 && !s.deaths.length; i++) s.tick();
    expect(s.deaths.length).toBe(1);
  });

  it("a death during a ride ends the ride, so the respawn stays put instead of drifting off to a second death", () => {
    const s = moonRideThroughIcicles();
    for (let i = 0; i < 30; i++) s.tick();
    s.runtime.die("test");
    expect(s.riding()).toBe(false);
    for (let i = 0; i < 5 * 60; i++) s.tick();
    expect(s.deaths.map((d) => d.reason)).toEqual(["test"]);
    expect(s.runtime.current).toBe("wick");
    expect(s.character.grounded).toBe(true);
  });
});
