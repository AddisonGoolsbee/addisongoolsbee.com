// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Group, Vector3 } from "three";
import { CharacterController, Moves, World, type MoveInput } from "../../src/engine/physics3d";
import { Look } from "../../src/engine/look";
import type { Interact } from "../../src/engine/interact";
import { createKit } from "../../src/worlds/galaxy/kit/art";
import { createRuntime } from "../../src/worlds/galaxy/kit/runtime";
import { PLAYER } from "../../src/worlds/galaxy/game";
import { PLANETS } from "../../src/worlds/galaxy/planets";
import { FLOWERS, HUSH_TOP, MOONLET, moonCenter, moonDir } from "../../src/worlds/galaxy/planets/hush";
import { HUSH } from "../../src/worlds/galaxy/layout";
import { on } from "../../src/worlds/galaxy/kit/place";
import type { Spot } from "../../src/worlds/galaxy/kit/types";

function setup() {
  const world = new World({ gravity: [] });
  const character = new CharacterController(world, { position: new Vector3(0, 6, 0), ...PLAYER });
  const moves = new Moves(character);
  const interact = { register: () => () => undefined } as unknown as Interact;
  const lit = new Set<string>();
  const deaths: string[] = [];
  const notes: string[] = [];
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
    onNote: (e) => notes.push(e),
    pieces: new Set(),
    sees: () => true,
    onPiece: () => undefined,
    onDie: (r) => deaths.push(r),
  });
  return { world, character, moves, runtime, lit, deaths, notes };
}

type Setup = ReturnType<typeof setup>;
const still: MoveInput = { x: 0, z: 0, run: false, jump: false, crouch: false };

const tick = (s: Setup, input: MoveInput = still) => {
  s.character.input = { ...input };
  s.moves.input(s.character.input);
  s.world.fixedStep();
};

const run = (s: Setup, seconds: number, input: MoveInput = still, until?: () => boolean) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    tick(s, input);
    if (until?.()) return true;
  }
  return false;
};

const stand = (s: Setup, planet: string, spot: Spot) => {
  s.runtime.last = planet;
  s.runtime.land(spot);
  run(s, 0.3);
};

const status = (s: Setup) => s.runtime.status();

describe("the deep", () => {
  const dodge = (s: Setup) => {
    for (let k = 0; k < 6; k++) {
      expect(run(s, 30, still, () => status(s).hushState === "mark" || status(s).hushState === "drink")).toBe(true);
      if (status(s).hushState === "drink") return;
      stand(s, "hush", on(HUSH.center, HUSH.radius, FLOWERS[status(s).hushFlower as number].clone().negate()));
      expect(run(s, 12, still, () => status(s).hushState === "drink" || status(s).hushState === "rise" || status(s).hushState === "seek")).toBe(true);
      if (status(s).hushState === "drink" || status(s).hushState === "seek") return;
    }
  };

  const perch = (s: Setup) => {
    stand(s, "hush", s.runtime.spotOf("hush"));
    dodge(s);
    expect(run(s, 10, still, () => status(s).hushState === "drink")).toBe(true);
    expect(s.runtime.dying).toBe(false);
    expect(s.runtime.hazards.find((h) => h.id === "hush:moth")!.looks!()).toMatch(/drinking/);
    return FLOWERS[status(s).hushFlower as number];
  };

  const slam = (s: Setup) => {
    run(s, 0.2, { ...still, jump: true });
    run(s, 0.15, { ...still, crouch: true });
    run(s, 1, still, () => status(s).hushState !== "drink");
  };

  const pound = (s: Setup, f: Vector3) => {
    const side = f.clone().cross(new Vector3(0, 1, 0)).normalize();
    stand(s, "hush", on(HUSH.center, HUSH.radius, f.clone().addScaledVector(side, 0.12).normalize()));
    slam(s);
  };

  const ride = (s: Setup) => {
    const up = moonDir(s.runtime.t);
    const side = up.clone().cross(new Vector3(0, 1, 0)).normalize();
    s.runtime.last = "hush";
    s.runtime.land(on(moonCenter(s.runtime.t), MOONLET.radius, up.clone().addScaledVector(side, 0.5).normalize()));
    run(s, 0.25);
  };

  it("startles the Hush off its lamp-flowers twice, then off the little moon's flower, and frees the beacon", () => {
    const s = setup();
    const beacon = s.runtime.beacons.find((b) => b.id === "hush")!;
    const home = s.runtime.blooms.find((b) => b.id === "hush-wick")!;
    expect(beacon.mastery).toBe(true);
    expect(beacon.locked!()).toBe(true);
    expect(home.hidden!()).toBe(true);
    const shellAt = beacon.spot.at.clone().addScaledVector(beacon.spot.up, 1.1);
    const shell = () => s.world.bodies.some((b) => b.position.distanceTo(shellAt) < 0.01);
    expect(shell()).toBe(true);
    for (let hit = 1; hit <= 2; hit++) {
      const f = perch(s);
      pound(s, FLOWERS[(FLOWERS.indexOf(f) + 2) % FLOWERS.length]);
      expect(status(s).hushHits).toBe(hit - 1);
      expect(status(s).hushState).toBe("drink");
      pound(s, f);
      expect(status(s).hushHits).toBe(hit);
      expect(s.runtime.dying).toBe(false);
      expect(beacon.locked!()).toBe(true);
    }
    stand(s, "hush", s.runtime.spotOf("hush"));
    dodge(s);
    expect(run(s, 10, still, () => status(s).hushState === "drink")).toBe(true);
    expect(status(s).hushMoon).toBe(true);
    pound(s, FLOWERS[0]);
    expect(status(s).hushHits).toBe(2);
    ride(s);
    expect(s.runtime.current).toBe("hush");
    expect(s.character.body.position.distanceTo(moonCenter(s.runtime.t))).toBeLessThan(MOONLET.radius + 1.6);
    slam(s);
    expect(status(s).hushHits).toBe(3);
    expect(beacon.locked!()).toBe(false);
    expect(s.notes).toEqual(["hit:hush:1", "hit:hush:2", "hit:hush:3", "free:hush"]);
    run(s, 4);
    expect(status(s).hushState).toBe("gone");
    expect(home.hidden!()).toBe(false);
    expect(shell()).toBe(false);
    stand(s, "hush", beacon.spot);
    run(s, 0.5);
    expect(s.lit.has("hush")).toBe(true);
  });

  it("swoops twice before it drinks once you have startled it", () => {
    const s = setup();
    pound(s, perch(s));
    expect(status(s).hushHits).toBe(1);
    let swoops = 0;
    let was = "";
    stand(s, "hush", s.runtime.spotOf("hush"));
    for (let k = 0; k < 4 && status(s).hushState !== "drink"; k++) {
      expect(run(s, 30, still, () => status(s).hushState === "mark" || status(s).hushState === "drink")).toBe(true);
      if (status(s).hushState === "drink") break;
      stand(s, "hush", on(HUSH.center, HUSH.radius, FLOWERS[status(s).hushFlower as number].clone().negate()));
      run(s, 12, still, () => {
        const now = String(status(s).hushState);
        if (now === "swoop" && was !== "swoop") swoops++;
        was = now;
        return now === "drink" || now === "rise";
      });
    }
    expect(status(s).hushState).toBe("drink");
    expect(swoops).toBe(2);
    expect(s.runtime.dying).toBe(false);
  });

  it("kills you when the Hush swoops through you, and keeps the hits you already landed", () => {
    const s = setup();
    pound(s, perch(s));
    expect(status(s).hushHits).toBe(1);
    expect(run(s, 30, still, () => status(s).hushState === "mark")).toBe(true);
    stand(s, "hush", on(HUSH.center, HUSH.radius, FLOWERS[status(s).hushFlower as number]));
    expect(s.runtime.dying).toBe(false);
    expect(run(s, 6, still, () => s.runtime.dying)).toBe(true);
    expect(status(s).hushState).toBe("swoop");
    expect(s.runtime.deathReason).toBe("hush:moth");
    run(s, 0.5);
    expect(status(s).hushHits).toBe(1);
    expect(status(s).hushState).toBe("circle");
  });

  it("makes the Hush's first dive for the lamp-flower nearest you", () => {
    for (const [i, f] of FLOWERS.entries()) {
      const t = setup();
      stand(t, "hush", on(HUSH.center, HUSH.radius, f.clone().add(HUSH_TOP.clone().multiplyScalar(0.3)).normalize()));
      expect(run(t, 30, still, () => status(t).hushState === "travel")).toBe(true);
      expect(status(t).hushFlower).toBe(i);
    }
  });

  it("spares you while the Hush drinks", () => {
    const s = setup();
    const f = perch(s);
    stand(s, "hush", on(HUSH.center, HUSH.radius, f));
    expect(run(s, 3, still, () => s.runtime.dying)).toBe(false);
    expect(status(s).hushState).toBe("drink");
  });
});
