// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { Group, Vector3 } from "three";
import { CharacterController, Grabber, Moves, World, type MoveInput } from "../../src/engine/physics3d";
import { Look } from "../../src/engine/look";
import type { Interact, Target } from "../../src/engine/interact";
import { createKit } from "../../src/worlds/galaxy/kit/art";
import { createRuntime } from "../../src/worlds/galaxy/kit/runtime";
import { PLAYER } from "../../src/worlds/galaxy/game";
import { spoke } from "../../src/worlds/galaxy/planets/spoke";
import { dial } from "../../src/worlds/galaxy/planets/dial";
import { DIAL, SPOKE } from "../../src/worlds/galaxy/layout";
import { CHIMNEY, LID, SLAB, chimneyFoot, chimneySide, chimneyTop, hiddenPlanets } from "../../src/worlds/galaxy/hidden";
import { isReached } from "../../src/hidden/reached";

function setup(at: Vector3, up: Vector3) {
  const world = new World({ gravity: [] });
  const character = new CharacterController(world, { position: at.clone(), ...PLAYER });
  const moves = new Moves(character);
  const grabber = new Grabber(world, character.body);
  const targets = new Map<string, Target>();
  const interact = { register: (t: Target) => (targets.set(t.id, t), () => void targets.delete(t.id)) } as unknown as Interact;
  const runtime = createRuntime({
    world,
    scene: new Group(),
    kit: createKit(),
    reduced: false,
    character,
    moves,
    interact,
    look: new Look(),
    planets: [spoke, dial, ...hiddenPlanets(grabber)],
    lit: new Set(),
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
  runtime.land({ at, up });
  return { world, character, moves, runtime, targets };
}

type S = ReturnType<typeof setup>;
const idle: MoveInput = { x: 0, z: 0, run: false, jump: false, crouch: false };

const tick = (s: S, input: Partial<MoveInput> = {}) => {
  const i = { ...idle, ...input };
  s.character.input = { ...i };
  s.moves.input(i);
  s.world.fixedStep();
};

const run = (s: S, seconds: number, input: (n: number) => Partial<MoveInput> = () => ({})) => {
  for (let n = 0; n < Math.round(seconds * 60); n++) tick(s, input(n));
};

const until = (s: S, seconds: number, done: () => boolean, input: (n: number) => Partial<MoveInput> = () => ({})) => {
  for (let n = 0; n < Math.round(seconds * 60); n++) {
    if (done()) return true;
    tick(s, input(n));
  }
  return done();
};

const face = (s: S, d: Vector3) => {
  const c = s.character;
  const f = d.clone().projectOnPlane(c.up);
  if (f.lengthSq() < 1e-8) return;
  f.normalize();
  c.yaw = Math.atan2(c.forward.clone().cross(f).dot(c.up), c.forward.dot(f));
};

const flat = (s: S, to: Vector3) => to.clone().sub(s.character.feet).projectOnPlane(s.character.up);
const height = (s: S, c: Vector3, r: number) => s.character.feet.distanceTo(c) - r;

const walkTo = (s: S, to: Vector3, seconds = 6, extra: Partial<MoveInput> = {}) =>
  until(s, seconds, () => flat(s, to).length() < 0.25, () => {
    face(s, flat(s, to));
    return { z: 1, ...extra };
  });

const climb = (s: S, to: Vector3) => {
  let n0 = -99;
  return until(s, 5, () => s.character.grounded && flat(s, to).length() < 0.3 && n0 > 0, (n) => {
    face(s, flat(s, to));
    if (s.character.grounded && flat(s, to).length() < 2.1 && n - n0 > 40) n0 = n;
    return { z: flat(s, to).length() > 0.3 ? 1 : 0, jump: n - n0 < 30 };
  });
};

beforeEach(() => localStorage.clear());

describe("the chimney on Spoke", () => {
  const side = chimneySide();
  const x = CHIMNEY.gap / 2 + CHIMNEY.wall / 2;

  it("climbs by kicking from wall to wall and steps onto the top", () => {
    const s = setup(chimneyFoot(0), CHIMNEY.up);
    run(s, 0.4);
    let dir = 1;
    let kicks = 0;
    const off = s.moves.on((e) => {
      if (e.kind === "kick") {
        kicks++;
        dir = e.normal.dot(side) > 0 ? 1 : -1;
      }
    });
    const top = chimneyTop(x);
    const up = until(s, 10, () => height(s, SPOKE.center, SPOKE.radius) > CHIMNEY.height + 0.2, (n) => {
      face(s, side.clone().multiplyScalar(dir));
      return { z: 1, jump: n < 3 || n % 4 < 2 };
    });
    expect(up).toBe(true);
    expect(kicks).toBeGreaterThan(3);
    expect(until(s, 3, () => s.character.grounded && height(s, SPOKE.center, SPOKE.radius) > CHIMNEY.height - 0.2, () => {
      face(s, flat(s, top));
      return { z: flat(s, top).length() > 0.3 ? 1 : 0 };
    })).toBe(true);
    run(s, 0.5);
    off();
    expect(isReached("galaxy-chimney")).toBe(true);
  });

  it("is too tall for a high jump and a spin, inside or out", () => {
    for (const from of [0, x + CHIMNEY.wall / 2 + 0.6]) {
      const s = setup(chimneyFoot(from), CHIMNEY.up);
      run(s, 0.4);
      let best = 0;
      run(s, 2.5, (n) => {
        best = Math.max(best, height(s, SPOKE.center, SPOKE.radius));
        face(s, side.clone().multiplyScalar(-1));
        return { crouch: n < 20, jump: (n >= 6 && n < 9) || (n > 40 && n < 44), z: n > 30 ? 0.4 : 0 };
      });
      expect(best).toBeLessThan(CHIMNEY.height - 1);
      expect(isReached("galaxy-chimney")).toBe(false);
    }
  });
});

describe("the cracked lid on Dial", () => {
  const top = DIAL.center.clone().addScaledVector(LID.up, DIAL.radius + LID.height + 0.3);
  const beside = () => {
    const side = new Vector3(1, 0, 0).projectOnPlane(LID.up).normalize();
    return DIAL.center.clone().addScaledVector(LID.up, DIAL.radius).addScaledVector(side, 2.6);
  };

  it("breaks under a ground pound and drops you inside", () => {
    const s = setup(beside(), LID.up);
    run(s, 0.4);
    climb(s, top);
    expect(s.character.grounded).toBe(true);
    expect(height(s, DIAL.center, DIAL.radius)).toBeGreaterThan(LID.height);
    run(s, 0.35, (n) => ({ jump: n < 20 }));
    run(s, 0.05, () => ({ crouch: true }));
    run(s, 2);
    expect(height(s, DIAL.center, DIAL.radius)).toBeLessThan(0.3);
    expect(isReached("galaxy-lid")).toBe(true);
    s.targets.get("hidden-find-galaxy-lid")!.act!();
  });

  it("holds when you walk, jump or fall onto it", () => {
    const s = setup(beside(), LID.up);
    run(s, 0.4);
    climb(s, top);
    run(s, 2.5, (n) => ({ jump: n % 50 < 4 }));
    run(s, 2.5, (n) => ({ crouch: n < 20, jump: n >= 6 && n < 9 }));
    run(s, 1);
    expect(height(s, DIAL.center, DIAL.radius)).toBeGreaterThan(LID.height);
    expect(isReached("galaxy-lid")).toBe(false);
  });

  it("keeps you out through the walls", () => {
    const s = setup(beside(), LID.up);
    run(s, 0.4);
    walkTo(s, top, 3);
    expect(height(s, DIAL.center, DIAL.radius)).toBeLessThan(0.3);
    expect(flat(s, top).length()).toBeGreaterThan(1.2);
    expect(isReached("galaxy-lid")).toBe(false);
  });
});

describe("under the slab on Dial", () => {
  const mid = DIAL.center.clone().addScaledVector(SLAB.up, DIAL.radius + SLAB.under + SLAB.edge);
  const ground = (d: number) => {
    const side = new Vector3(0, 0, 1).projectOnPlane(SLAB.up).normalize();
    return DIAL.center.clone().addScaledVector(SLAB.up, DIAL.radius).addScaledVector(side, d);
  };

  it("lets you walk over the rim and stand on its underside", () => {
    const s = setup(ground(SLAB.half + 1.2), SLAB.up);
    run(s, 0.4);
    run(s, 0.8, (n) => {
      face(s, flat(s, mid));
      return { crouch: n < 12, jump: n >= 6 && n < 9, z: n > 12 ? 1 : 0 };
    });
    expect(until(s, 3, () => s.character.grounded && height(s, DIAL.center, DIAL.radius) > SLAB.under + 0.2, () => {
      face(s, flat(s, mid));
      return { z: 1 };
    })).toBe(true);
    const away = ground(-(SLAB.half + 3));
    let under = false;
    face(s, away.clone().sub(s.character.feet));
    run(s, 4, () => {
      if (s.character.up.dot(SLAB.up) < -0.9 && s.character.grounded) under = true;
      return { z: under ? 0 : 1 };
    });
    expect(s.character.up.dot(SLAB.up)).toBeLessThan(-0.8);
    expect(isReached("galaxy-slab")).toBe(true);
  });

  it("drops you if you jump at the underside from the ground", () => {
    for (const d of [0.9, 1.3]) {
      const s = setup(ground(d), SLAB.up);
      run(s, 0.4);
      run(s, 2, (n) => ({ jump: n < 4 || (n > 20 && n < 24) }));
      run(s, 2, (n) => ({ crouch: n < 20, jump: n >= 6 && n < 9 || (n > 30 && n < 33) }));
      run(s, 1);
      expect(s.character.up.dot(SLAB.up)).toBeGreaterThan(0.8);
      expect(isReached("galaxy-slab")).toBe(false);
    }
  });
});
