// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Group, Vector3 } from "three";
import { CharacterController, Moves, World, flight, gravityAt, type MoveInput } from "../../src/engine/physics3d";
import { Look } from "../../src/engine/look";
import type { Interact } from "../../src/engine/interact";
import { createKit } from "../../src/worlds/galaxy/kit/art";
import { createRuntime } from "../../src/worlds/galaxy/kit/runtime";
import { PLAYER } from "../../src/worlds/galaxy/game";
import { PLANETS } from "../../src/worlds/galaxy/planets";
import { BORE } from "../../src/worlds/galaxy/planets/bore";
import { BLINK, blinkAt } from "../../src/worlds/galaxy/planets/blink";
import { CUPS, cupSpot, BALL, teeSpot } from "../../src/worlds/galaxy/planets/divot";
import { cannonSpot } from "../../src/worlds/galaxy/planets/hoop";
import { THAW, cometAt, meltAt } from "../../src/worlds/galaxy/planets/thaw";
import { WARPS } from "../../src/worlds/galaxy/planets/warp";
import { DIVOT, SPRIG, YONDER } from "../../src/worlds/galaxy/layout";

function setup(sees = () => true) {
  const world = new World({ gravity: [] });
  const character = new CharacterController(world, { position: new Vector3(0, 6, 0), ...PLAYER });
  const moves = new Moves(character);
  const interact = { register: () => () => undefined } as unknown as Interact;
  const awards: string[] = [];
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
    sees,
    onPiece: (p) => awards.push(p.id),
    onDie: () => undefined,
  });
  return { world, character, moves, runtime, awards };
}

const run = (s: ReturnType<typeof setup>, seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    s.character.input = { x: 0, z: 0, run: false, jump: false, crouch: false };
    s.moves.input(s.character.input);
    s.world.fixedStep();
  }
};

const done = (s: ReturnType<typeof setup>, id: string) => s.runtime.pieces.find((p) => p.id === id)?.finished;

const tick = (s: ReturnType<typeof setup>, input: Partial<MoveInput>) => {
  s.character.input = { x: 0, z: 0, run: false, jump: false, crouch: false, ...input };
  s.moves.input(s.character.input);
  s.world.fixedStep();
};

const peak = (planet: string) => {
  const p = PLANETS.find((x) => x.id === planet)!;
  let best = 0;
  for (const spin of [0, 20, 30, 40, 50, 60, 70, 80, 90])
    for (const high of [true, false]) {
      const s = setup();
      s.runtime.land(s.runtime.spotOf(planet));
      for (let i = 0; i < 40; i++) tick(s, {});
      for (let i = 0; i < 240; i++) {
        tick(s, { jump: i < 40 || (spin > 0 && i >= spin && i < spin + 3), crouch: high && i < 3 });
        best = Math.max(best, s.character.feet.distanceTo(p.center) - p.size);
      }
    }
  return best;
};

describe("the open pieces", () => {
  it("registers a piece for every new set piece", () => {
    const s = setup();
    expect(s.runtime.pieces.map((p) => p.id).sort()).toEqual(["blink", "crumble", "dial", "divot", "spoke", "squall", "thaw", "warp", "warp-deep", "yonder"]);
  });

  it("sinks a slow ball in both planet cups, then the cup under the disc, finishes Divot once and tees the ball up again", () => {
    const s = setup();
    const ball = s.world.bodies.find((b) => b.name === "divot-ball")!;
    [...CUPS, null].forEach((_, i) => {
      expect(done(s, "divot")).toBe(false);
      const cup = cupSpot(i);
      ball.teleport(cup.at.addScaledVector(cup.up, BALL.radius + 0.05), ball.quaternion);
      ball.velocity.set(0, 0, 0);
      run(s, 0.8);
      if (i < CUPS.length) expect(s.runtime.status().divotSunk).toBe(i + 1);
    });
    expect(done(s, "divot")).toBe(true);
    expect(s.awards).toEqual(["divot"]);
    expect(s.runtime.status().divotSunk).toBe(0);
    expect(s.world.bodies.includes(ball)).toBe(true);
    expect(ball.position.distanceTo(teeSpot().at)).toBeLessThan(0.1);
    s.runtime.clearPieces();
    run(s, 0.1);
    s.runtime.frame(1 / 60, new Vector3());
    expect(s.runtime.status().divotGold).toBe(0);
    expect(s.runtime.status().divotSunk).toBe(0);
    expect(s.world.bodies.includes(ball)).toBe(true);
    expect(ball.position.distanceTo(DIVOT.center)).toBeLessThan(DIVOT.radius + 0.6);
  });

  it("lets the Hoop cannon reach Yonder", () => {
    const s = setup();
    const seat = cannonSpot();
    const from = seat.at.clone().addScaledVector(seat.up, BORE.height + 0.9);
    const h = s.world.fixed / s.world.substeps;
    let best = Infinity;
    const g = new Vector3();
    for (let a = 0; a < 72; a++)
      for (let p = 0; p < 18; p++) {
        const side = new Vector3(Math.cos((a / 72) * Math.PI * 2), 0, Math.sin((a / 72) * Math.PI * 2)).projectOnPlane(seat.up).normalize();
        const v = side.multiplyScalar(Math.cos((p / 18) * (Math.PI / 2))).addScaledVector(seat.up, Math.sin((p / 18) * (Math.PI / 2))).normalize().multiplyScalar(BORE.speed);
        // the same steps flight(from, v, t, h) takes for each t, continued instead of restarted
        const at = from.clone();
        let steps = 0;
        for (let t = 0.2; t < BORE.flight; t += 0.1) {
          for (const n = Math.round(t / h); steps < n; steps++) {
            v.addScaledVector(gravityAt(s.world.zones, at, g), h);
            at.addScaledVector(v, h);
          }
          best = Math.min(best, at.distanceTo(YONDER.center) - YONDER.radius);
        }
      }
    expect(best).toBeLessThan(0.8);
  });

  it("fires you out of the Hoop cannon when you jump from its seat", () => {
    const s = setup();
    const seat = cannonSpot();
    s.runtime.land({ at: seat.at.clone().addScaledVector(seat.up, BORE.height), up: seat.up.clone() });
    for (let i = 0; i < 40; i++) tick(s, {});
    expect(s.character.grounded).toBe(true);
    for (let i = 0; i < 6; i++) tick(s, { jump: true });
    expect(s.character.body.velocity.length()).toBeGreaterThan(BORE.speed * 0.8);
  });

  it("carries you through a ring with your speed", () => {
    const s = setup();
    const a = WARPS.sprig;
    const b = WARPS.lodestone;
    s.character.teleport(a.at.clone().addScaledVector(a.normal, -0.6).addScaledVector(a.up, -s.character.ride), a.up);
    s.character.launch(a.normal.clone().multiplyScalar(6), 0.4);
    run(s, 0.3);
    expect(s.character.body.position.distanceTo(b.at)).toBeLessThan(2.5);
    expect(s.character.body.velocity.length()).toBeGreaterThan(4);
    expect(done(s, "warp")).toBe(true);
  });

  it("hops Blink away once you look away, and holds still while watched", () => {
    const watched = setup();
    run(watched, 1);
    expect(watched.runtime.status().blinkHops).toBe(0);
    const up = blinkAt(0).sub(SPRIG.center).normalize();
    const holder = (feet: number) => watched.world.zoneAt(SPRIG.center.clone().addScaledVector(up, SPRIG.radius + feet + watched.character.ride))?.name;
    expect(holder(PLAYER.jump ** 2 / 26)).toBe("sprig");
    expect(holder(peak("sprig") - 1)).toBe("blink");
    const away = setup(() => false);
    away.runtime.land(away.runtime.spotOf("sprig"));
    run(away, BLINK.unseen + 0.3);
    expect(away.runtime.status().blinkHops).toBeGreaterThan(0);
  });

  it("swings the comet past Wick, melting it, without hitting a planet", () => {
    expect(meltAt(cometAt(0))).toBe(false);
    let near = Infinity;
    const clear: string[] = [];
    for (let t = 0; t < THAW.period; t += 0.25) {
      const c = cometAt(t);
      near = Math.min(near, c.distanceTo(PLANETS[0].center));
      for (const p of PLANETS) if (!["thaw", "blink", "wick"].includes(p.id) && c.distanceTo(p.center) < p.size + THAW.shell + 4) clear.push(`${p.id} ${t}`);
    }
    expect(meltAt(cometAt(THAW.period / 2))).toBe(true);
    expect(near).toBeGreaterThan(PLANETS[0].size + THAW.shell + 3);
    expect(clear).toEqual([]);
  });
});
