// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { Group, Vector3 } from "three";
import { CharacterController, Moves, World } from "../../src/engine/physics3d";
import { Look } from "../../src/engine/look";
import type { Interact } from "../../src/engine/interact";
import { createKit } from "../../src/worlds/galaxy/kit/art";
import { createRuntime } from "../../src/worlds/galaxy/kit/runtime";
import { PLAYER } from "../../src/worlds/galaxy/game";
import { PLANETS } from "../../src/worlds/galaxy/planets";
import { inputOf } from "../../src/worlds/galaxy/hook";
import { WICK } from "../../src/worlds/galaxy/layout";
import { chain } from "../../src/pocket/chain";
import { createPocket } from "../../src/pocket/core";
import { sky } from "../../src/pocket/sky";
import { GALAXY_PLACES, galaxy } from "../../src/pocket/galaxy";

function setup(glints = new Set<string>()) {
  const world = new World({ gravity: [] });
  const character = new CharacterController(world, { position: new Vector3(0, 6, 0), ...PLAYER });
  const moves = new Moves(character);
  const runtime = createRuntime({ world, scene: new Group(), kit: createKit(), reduced: false, character, moves, interact: { register: () => () => undefined } as unknown as Interact, look: new Look(), planets: PLANETS, lit: new Set(), glints, grab: () => undefined, reaches: () => true, onLit: () => undefined, onGlint: () => undefined, onFly: () => undefined, onPetal: () => undefined, onNote: () => undefined, pieces: new Set(), sees: () => true, onPiece: () => undefined, onDie: () => undefined });
  const run = (keys: string[], ms: number) => {
    for (let i = 0; i < Math.round((ms / 1000) * 60); i++) {
      character.input = inputOf(keys);
      moves.input(character.input);
      world.fixedStep();
    }
  };
  return { character, runtime, run };
}

describe("the shoal's secrets", () => {
  it("two high jumps climb the lighthouse to the bloom to Lull on its roof", () => {
    const { character, runtime, run } = setup();
    const top = WICK.center.y + WICK.radius;
    const flat = (p: Vector3) => new Vector3(p.x, 0, p.z);
    const hop = (to: Vector3) => {
      character.forward.copy(flat(to).sub(flat(character.feet)).normalize());
      run([], 300);
      run(["KeyC"], 200);
      run(["KeyC", "Space"], 400);
      for (let i = 0; i < 90 && flat(character.feet).distanceTo(flat(to)) > 0.3; i++) run(["KeyW"], 1000 / 60);
      run([], 1000);
    };
    runtime.land({ at: new Vector3(2.6, top, 0.3), up: new Vector3(0, 1, 0) });
    const pad = runtime.blooms.find((b) => b.id === "wick-lull")!.pad.at;
    hop(new Vector3(1.55, 0, 0.3));
    expect(character.grounded).toBe(true);
    expect(character.feet.y - top).toBeGreaterThan(2.6);
    expect(character.feet.y - top).toBeLessThan(3);
    hop(pad);
    expect(character.grounded).toBe(true);
    expect(character.feet.distanceTo(pad)).toBeLessThan(0.95);
  });

  it("the bloom to Mote only shows once every glint on Sprig is taken", () => {
    const shut = setup().runtime.blooms.find((b) => b.id === "sprig-mote")!;
    expect(shut.hidden!()).toBe(true);
    const all = new Set(Array.from({ length: 5 }, (_, i) => `sprig:g${i}`));
    const open = setup(all).runtime.blooms.find((b) => b.id === "sprig-mote")!;
    expect(open.hidden!()).toBe(false);
  });
});

describe("the shoal's pocket", () => {
  const memory = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  };

  it("twists ring grit onto the spare wick and lights Wick gold with it", () => {
    vi.useFakeTimers();
    const p = createPocket(memory());
    p.register(chain);
    p.register(sky);
    p.register(galaxy);
    p.enter("galaxy");
    p.give("galaxy-wick");
    p.give("sky-grit");
    p.hold("galaxy-wick");
    p.use();
    vi.advanceTimersByTime(1500);
    expect(p.has("galaxy-sparkler")).toBe(true);
    p.hold("galaxy-sparkler");
    p.at(GALAXY_PLACES.wick, true);
    p.use(true);
    vi.advanceTimersByTime(1500);
    expect(p.found("galaxy-gold")).toBe(true);
    vi.useRealTimers();
  });

  it("keeps every blurb short enough for the pocket card", () => {
    for (const d of [...galaxy.items!, ...galaxy.unlocks!, ...sky.items!, ...sky.unlocks!]) expect(d.blurb.length, d.id).toBeLessThanOrEqual(60);
  });
});
