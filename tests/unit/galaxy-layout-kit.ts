import { Group, Vector3 } from "three";
import { CharacterController, Moves, World, flight } from "../../src/engine/physics3d";
import { Look } from "../../src/engine/look";
import type { Interact } from "../../src/engine/interact";
import { createKit } from "../../src/worlds/galaxy/kit/art";
import { createRuntime } from "../../src/worlds/galaxy/kit/runtime";
import { PLAYER } from "../../src/worlds/galaxy/game";
import { PLANETS } from "../../src/worlds/galaxy/planets";

export function setup() {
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

export const run = (s: ReturnType<typeof setup>, seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    s.character.input = { x: 0, z: 0, run: false, jump: false, crouch: false };
    s.moves.input(s.character.input);
    s.world.fixedStep();
  }
};

// split across galaxy-blooms-*.test.ts so the flights run in parallel
export function flyBlooms(part: number, parts: number) {
  const s = setup();
  const misses: string[] = [];
  const open = s.runtime.blooms.filter((b) => !b.leave && b.id !== "thaw-home");
  for (const b of open.filter((_, i) => i % parts === part)) {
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
  return misses;
}

const FIRST_TOUCH: Record<string, number> = { "wick-lull": 0.23, "wick-sprig": 0.22, "wick-cube": 0.16, "wick-inkwell": 0.23, "wick-locket": 0.22, "sprig-home": 0.15, "sprig-mote": 0.22, "sprig-on": 0.22, "pebbles-home": 0.22, "pebbles-divot": 0.12, "pebbles-on": 0.21, "puffball-home": 0.24, "puffball-squall": 0.24, "puffball-on": 0.15, "orrery-home": 0.14, "orrery-wick": 0.46, "cube-home": 0.18, "cube-on": 0.22, "hoop-home": 0.21, "hoop-on": 0.13, "hoop-dial": 0.23, "rusk-home": 0.21, "rusk-on": 0.15, "gust-home": 0.30, "gust-wick": 0.28, "gust-vane": 0.25, "gust-off": 0.24, "gust-down": 0.24, "inkwell-home": 0.15, "inkwell-on": 0.12, "lodestone-home": 0.16, "lodestone-on": 0.23, "lodestone-spoke": 0.24, "tick-home": 0.22, "tick-wick": 0.19, "tick-crumble": 0.35, "locket-home": 0.22, "locket-out": 0.10, "locket-on": 0.21, "ewer-home": 0.17, "ewer-on": 0.23, "ewer-out": 0.26, "tide-home": 0.09, "tide-on": 0.23, "hush-home": 0.19, "hush-wick": 0.23, "mote-home": 0.22, "lull-home": 0.38, "divot-home": 0.22, "yonder-home": 0.22, "yonder-far": 0.34, "crumble-home": 0.25, "spoke-home": 0.24, "dial-home": 0.22, "squall-back": 0.22, "squall-home": 0.31, "divot-disc": 0.22 };

export function touchBlooms(part: number, parts: number) {
  const s = setup();
  const off: string[] = [];
  const open = s.runtime.blooms.filter((b) => !b.leave && b.id !== "thaw-home");
  for (const b of open.filter((_, i) => i % parts === part)) {
    s.runtime.last = b.planet;
    s.runtime.land(b.pad);
    run(s, 0.4);
    s.runtime.fly(b, s.character.body.position.clone());
    const to = s.runtime.spotOf(b.to);
    const time = s.runtime.flying?.time ?? 0;
    let touch = Infinity;
    for (let i = 0; i < Math.round((time + 1) * 60) && touch === Infinity; i++) {
      run(s, 1 / 60);
      const hit = [...s.world.contacts(s.character.body), ...s.world.contacts(s.character.legs)].some((m) => m.a.kind === "static" || m.b.kind === "static");
      if (hit || s.character.grounded) touch = s.character.feet.distanceTo(to.at);
    }
    if (FIRST_TOUCH[b.id] === undefined) off.push(`${b.id} has no recorded first touch`);
    else if (!(Math.abs(touch - FIRST_TOUCH[b.id]) < 0.5)) off.push(`${b.id}: ${touch.toFixed(2)} m, was ${FIRST_TOUCH[b.id]} m`);
  }
  return off;
}
