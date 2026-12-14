import { describe, expect, it } from "vitest";
import { Group, Vector3 } from "three";
import { CharacterController, Moves, World, type MoveInput } from "../../src/engine/physics3d";
import { Look } from "../../src/engine/look";
import type { Interact } from "../../src/engine/interact";
import { createKit } from "../../src/worlds/galaxy/kit/art";
import { createRuntime } from "../../src/worlds/galaxy/kit/runtime";
import { PLAYER } from "../../src/worlds/galaxy/game";
import { PLANETS } from "../../src/worlds/galaxy/planets";
import { LANE, MOON, MOON_DIR, THORNS, thornDir, tideAt } from "../../src/worlds/galaxy/planets/tide";
import { FLOWERS, HUSH_TOP } from "../../src/worlds/galaxy/planets/hush";
import { HUSH, TIDE } from "../../src/worlds/galaxy/layout";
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

const jump = (s: Setup, high = false) => {
  if (high) run(s, 0.1, { ...still, crouch: true });
  run(s, 0.4, { ...still, jump: true, crouch: high });
};

const status = (s: Setup) => s.runtime.status();

describe("the deep", () => {
  it("loosens Tide's hold at high tide and tightens it at low tide", () => {
    const s = setup();
    const under = on(TIDE.center, TIDE.radius, MOON_DIR).at.addScaledVector(MOON_DIR, 0.9);
    const atMoon = on(MOON.center, MOON.radius, MOON_DIR.clone().negate()).at.addScaledVector(MOON_DIR, -0.9);
    const pull = (p: Vector3) => s.world.gravityAt(p).length();
    const toTide = (p: Vector3) => s.world.gravityAt(p).dot(TIDE.center.clone().sub(p).normalize());
    run(s, 0.5, still, () => tideAt(s.runtime.t, false) === 0);
    const low = { under: pull(under), moon: toTide(atMoon) };
    run(s, 20, still, () => tideAt(s.runtime.t, false) === 1);
    const high = { under: pull(under), moon: toTide(atMoon) };
    expect(low.under).toBeGreaterThan(11);
    expect(high.under).toBeLessThan(3);
    expect(low.moon).toBeGreaterThan(-3);
    expect(high.moon).toBeLessThan(-15);
  });

  it("rings Tide's far-side beacon with thistles, open only down the lane", () => {
    const s = setup();
    const thorns = s.runtime.hazards.filter((h) => h.planet === "tide" && h.kind === "thistle");
    expect(thorns.length).toBe(THORNS.slots - 1);
    const across = MOON_DIR.clone().cross(LANE);
    for (let deg = 0; deg < 360; deg += 3) {
      const a = (deg * Math.PI) / 180;
      const off = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      const open = off < 0.12;
      if (!open && off < 0.3) continue;
      for (const polar of [THORNS.polar - 0.15, THORNS.polar, THORNS.polar + 0.15]) {
        const d = MOON_DIR.clone().multiplyScalar(Math.cos(polar)).addScaledVector(LANE, Math.sin(polar) * Math.cos(a)).addScaledVector(across, Math.sin(polar) * Math.sin(a)).normalize();
        const p = on(MOON.center, MOON.radius, d).at;
        if (polar === THORNS.polar) expect(thorns.some((h) => h.hit(p)), `${deg} deg`).toBe(!open);
        if (open) expect(thorns.some((h) => h.hit(p)), `${deg} deg at ${polar}`).toBe(false);
      }
    }
    expect(thornDir(1).angleTo(MOON_DIR)).toBeCloseTo(THORNS.polar, 5);
  });

  const leap = (s: Setup, from: Spot, phase: number, high = false) => {
    run(s, 30, still, () => Math.abs(tideAt(s.runtime.t, false) - phase) < 1e-6 && tideAt(s.runtime.t + 0.5, false) === phase);
    stand(s, "tide", from);
    jump(s, high);
    run(s, 3, still, () => s.character.grounded);
    run(s, 0.3);
    expect(s.runtime.dying).toBe(false);
    return s.character.feet.distanceTo(MOON.center) < s.character.feet.distanceTo(TIDE.center) ? "moon" : "tide";
  };

  it("carries a jump across to the moon at high tide and holds it close at low tide", () => {
    const s = setup();
    const near = on(TIDE.center, TIDE.radius, MOON_DIR);
    expect(leap(s, near, 0)).toBe("tide");
    expect(leap(s, near, 0, true)).toBe("tide");
    expect(leap(s, near, 1)).toBe("moon");
    const back = on(MOON.center, MOON.radius, MOON_DIR.clone().negate());
    expect(leap(s, back, 1)).toBe("moon");
    expect(leap(s, back, 0)).toBe("tide");
  });

  const perch = (s: Setup) => {
    stand(s, "hush", s.runtime.spotOf("hush"));
    expect(run(s, 30, still, () => status(s).hushState === "mark")).toBe(true);
    const f = FLOWERS[status(s).hushFlower as number];
    stand(s, "hush", on(HUSH.center, HUSH.radius, f.clone().negate()));
    expect(run(s, 10, still, () => status(s).hushState === "drink")).toBe(true);
    expect(s.runtime.dying).toBe(false);
    expect(s.runtime.hazards.find((h) => h.id === "hush:moth")!.looks!()).toMatch(/drinking/);
    return f;
  };

  const pound = (s: Setup, f: Vector3) => {
    const side = f.clone().cross(new Vector3(0, 1, 0)).normalize();
    stand(s, "hush", on(HUSH.center, HUSH.radius, f.clone().addScaledVector(side, 0.12).normalize()));
    run(s, 0.2, { ...still, jump: true });
    run(s, 0.15, { ...still, crouch: true });
    run(s, 1, still, () => status(s).hushState !== "drink");
  };

  it("startles the Hush off its lamp-flower with three ground pounds and frees the beacon", () => {
    const s = setup();
    const beacon = s.runtime.beacons.find((b) => b.id === "hush")!;
    const home = s.runtime.blooms.find((b) => b.id === "hush-wick")!;
    expect(beacon.mastery).toBe(true);
    expect(beacon.locked!()).toBe(true);
    expect(home.hidden!()).toBe(true);
    const shellAt = beacon.spot.at.clone().addScaledVector(beacon.spot.up, 1.1);
    const shell = () => s.world.bodies.some((b) => b.position.distanceTo(shellAt) < 0.01);
    expect(shell()).toBe(true);
    for (let hit = 1; hit <= 3; hit++) {
      const f = perch(s);
      pound(s, FLOWERS[(FLOWERS.indexOf(f) + 2) % FLOWERS.length]);
      expect(status(s).hushHits).toBe(hit - 1);
      expect(status(s).hushState).toBe("drink");
      pound(s, f);
      expect(status(s).hushHits).toBe(hit);
      expect(s.runtime.dying).toBe(false);
      expect(beacon.locked!()).toBe(hit < 3);
    }
    expect(s.notes).toEqual(["hit:hush:1", "hit:hush:2", "hit:hush:3", "free:hush"]);
    run(s, 4);
    expect(status(s).hushState).toBe("gone");
    expect(home.hidden!()).toBe(false);
    expect(shell()).toBe(false);
    stand(s, "hush", beacon.spot);
    run(s, 0.5);
    expect(s.lit.has("hush")).toBe(true);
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
