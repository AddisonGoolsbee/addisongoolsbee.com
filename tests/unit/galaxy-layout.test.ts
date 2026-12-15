import { describe, expect, it } from "vitest";
import { Group, Vector3 } from "three";
import { CharacterController, Moves, World, flight } from "../../src/engine/physics3d";
import { Look } from "../../src/engine/look";
import type { Interact } from "../../src/engine/interact";
import { createKit } from "../../src/worlds/galaxy/kit/art";
import { createRuntime } from "../../src/worlds/galaxy/kit/runtime";
import { PLAYER } from "../../src/worlds/galaxy/game";
import { PLANETS } from "../../src/worlds/galaxy/planets";
import { SHOAL } from "../../src/worlds/galaxy/layout";
import { fromMoon, toMoon } from "../../src/worlds/galaxy/sky";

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
    reaches: () => true,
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

const run = (s: ReturnType<typeof setup>, seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    s.character.input = { x: 0, z: 0, run: false, jump: false, crouch: false };
    s.moves.input(s.character.input);
    s.world.fixedStep();
  }
};

describe("the shoal", () => {
  it("gives every arrival, pad, lamp and glint to its own planet's pull", () => {
    const { runtime } = setup();
    const owned = (at: Vector3, up: Vector3) => runtime.ownerAt(at.clone().addScaledVector(up, 0.9));
    for (const [id, s] of runtime.spots) if (!id.includes(":")) expect(owned(s.at, s.up), id).toBe(s.planet);
    for (const b of runtime.blooms) expect(owned(b.pad.at, b.pad.up), b.id).toBe(b.planet);
    for (const b of runtime.beacons) expect(owned(b.spot.at, b.spot.up), b.id).toBe(b.planet);
  });

  it("keeps every pad, lamp, jug, find and checkpoint out of each other's way", () => {
    const { runtime } = setup();
    const things: [string, Vector3][] = [
      ...runtime.blooms.map((b): [string, Vector3] => [`bloom ${b.id}`, b.pad.at]),
      ...runtime.beacons.map((b): [string, Vector3] => [`beacon ${b.id}`, b.spot.at]),
      ...runtime.checkpoints.map((c): [string, Vector3] => [`checkpoint ${c.id}`, c.spot.at]),
      ...runtime.jugs.map((j, i): [string, Vector3] => [`jug ${i}`, j.home]),
      ...[...runtime.finds].map(([id, f]): [string, Vector3] => [`find ${id}`, f.body.position]),
    ];
    const close: string[] = [];
    things.forEach(([a, p], i) => things.slice(i + 1).forEach(([b, q]) => p.distanceTo(q) < 1.6 && close.push(`${a} / ${b} ${p.distanceTo(q).toFixed(2)}`)));
    expect(close).toEqual([]);
  });

  it("stands you on every planet you can arrive at", () => {
    const s = setup();
    for (const p of PLANETS) {
      s.runtime.land(s.runtime.spotOf(p.id));
      run(s, 1);
      expect(s.character.grounded, p.id).toBe(true);
      expect(s.runtime.current, p.id).toBe(p.id);
      expect(s.runtime.dying, p.id).toBe(false);
    }
  });

  it("flies every open bloom to where it says", () => {
    const s = setup();
    const misses: string[] = [];
    for (const b of s.runtime.blooms) {
      if (b.leave || b.id === "thaw-home") continue;
      s.runtime.last = b.planet;
      s.runtime.land(b.pad);
      run(s, 0.4);
      const from = s.character.body.position.clone();
      s.runtime.fly(b, from);
      const to = s.runtime.spotOf(b.to);
      const v = s.character.body.velocity.clone();
      const time = s.runtime.flying?.time ?? 0;
      const h = s.world.fixed / s.world.substeps;
      const late = flight(s.world.zones, from, v, time, h).sub(flight(s.world.zones, from, v, time - 0.15, h)).normalize();
      if (v.clone().normalize().dot(b.pad.up) < 0.3) misses.push(`${b.id}: leaves below the horizon`);
      if (-late.dot(to.up) < 0.25) misses.push(`${b.id}: skims in sideways`);
      run(s, time + 1);
      const off = s.character.feet.distanceTo(to.at);
      if (s.runtime.current !== to.planet || !s.character.grounded || off > 2) misses.push(`${b.id}: ${s.runtime.current} ${s.character.grounded} ${off.toFixed(1)}`);
    }
    expect(misses).toEqual([]);
  });

  it("lists every planet but the hidden ones for the moon's backdrop, where the moon can place them", () => {
    expect(SHOAL.map((p) => p.id).sort()).toEqual(PLANETS.filter((p) => p.region !== "hidden").map((p) => p.id).sort());
    for (const p of SHOAL) expect(PLANETS.find((x) => x.id === p.id)!.center.distanceTo(p.center), p.id).toBeLessThan(1e-9);
    const p = new Vector3(12, -40, 7);
    const back = fromMoon(toMoon(p).toArray() as [number, number, number]);
    expect(back.distanceTo(p)).toBeLessThan(1e-9);
  });
});
