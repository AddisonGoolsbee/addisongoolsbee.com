import { describe, expect, it } from "vitest";
import { Group, Vector3 } from "three";
import { CharacterController, Moves, World, type MoveInput } from "../../src/engine/physics3d";
import { Look } from "../../src/engine/look";
import type { Interact } from "../../src/engine/interact";
import { createKit } from "../../src/worlds/galaxy/kit/art";
import { createRuntime } from "../../src/worlds/galaxy/kit/runtime";
import { PLAYER } from "../../src/worlds/galaxy/game";
import { PLANETS } from "../../src/worlds/galaxy/planets";
import { AXIS, LAMP, SLOSH, around, ground, handleTop, sloshAt } from "../../src/worlds/galaxy/planets/ewer";
import { LANE, MOON, MOON_DIR, THORNS, thornDir, tideAt } from "../../src/worlds/galaxy/planets/tide";
import { FLOWERS, HUSH_TOP, MOONLET, moonCenter, moonDir } from "../../src/worlds/galaxy/planets/hush";
import { EWER, HUSH, TIDE } from "../../src/worlds/galaxy/layout";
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
  it("drowns the Ewer's low ground only where the sloshing sea covers it", () => {
    const s = setup();
    const sea = s.runtime.hazards.find((h) => h.planet === "ewer")!;
    const valley = [around(95, 75), around(60, 200), around(120, 310)].map((d) => ground(d).at);
    let wet = 0;
    let dry = 0;
    for (let i = 0; i < 240; i++) {
      run(s, 1 / 12);
      const { center, radius } = sloshAt(s.runtime.t, false);
      for (const p of valley) {
        const covered = p.distanceTo(center) < radius - SLOSH.sunk;
        expect(sea.hit(p)).toBe(covered);
        if (covered) wet++;
        else dry++;
      }
    }
    expect(wet).toBeGreaterThan(150);
    expect(dry).toBeGreaterThan(150);
  });

  it("keeps the Ewer's rim, handle, spout and foot above the highest slosh", () => {
    const s = setup();
    const spout = s.runtime.blooms.find((b) => b.id === "ewer-on")!.pad;
    const safe: [string, Spot][] = [
      ["arrival", s.runtime.spotOf("ewer")],
      ["tide landing", s.runtime.spotOf("ewer:tide")],
      ["handle", handleTop(1)],
      ["spout", spout],
      ["handle's low end", handleTop(4)],
      ["foot", ground(AXIS.clone().negate())],
      ["checkpoint", s.runtime.checkpoints.find((c) => c.planet === "ewer")!.spot],
    ];
    for (const [name, spot] of safe) {
      stand(s, "ewer", spot);
      const died = run(s, SLOSH.period, still, () => s.runtime.dying);
      expect(died, name).toBe(false);
      expect(s.runtime.current, name).toBe("ewer");
    }
  });

  it("keeps the Ewer's belly dry in the trough and drowns you when the crest swings round", () => {
    const s = setup();
    const spot = ground(around(100, 255));
    const clear = () => {
      const { center, radius } = sloshAt(s.runtime.t + 0.3, false);
      return spot.at.distanceTo(center) > radius + 0.2;
    };
    run(s, SLOSH.period, still, clear);
    stand(s, "ewer", spot);
    const start = s.runtime.t;
    expect(run(s, SLOSH.period, still, () => s.runtime.dying)).toBe(true);
    expect(s.runtime.t - start).toBeGreaterThan(1);
    expect(s.runtime.deathReason).toMatch(/^ewer:sea/);
    const { center, radius } = sloshAt(s.runtime.t, false);
    expect(s.character.feet.distanceTo(center)).toBeLessThan(radius);
  });

  it("keeps the Ewer's lamp dark under the sea and lights it in the trough", () => {
    const s = setup();
    const beacon = s.runtime.beacons.find((b) => b.id === "ewer")!;
    expect(beacon.spot.at.distanceTo(ground(LAMP).at)).toBeLessThan(1e-6);
    let wet = 0;
    for (let i = 0; i < SLOSH.period * 12; i++) {
      run(s, 1 / 12);
      const { center, radius } = sloshAt(s.runtime.t, false);
      const covered = beacon.spot.at.distanceTo(center) < radius - SLOSH.sunk;
      expect(beacon.locked!()).toBe(covered);
      if (covered) wet++;
    }
    expect(wet / (SLOSH.period * 12)).toBeGreaterThan(0.4);
    run(s, SLOSH.period, still, () => beacon.locked!());
    run(s, SLOSH.period, still, () => !beacon.locked!());
    stand(s, "ewer", beacon.spot);
    expect(run(s, 1, still, () => s.lit.has("ewer"))).toBe(true);
  });

  it("floats the Ewer's water jugs up on the sea and sets them down in the trough", () => {
    const s = setup();
    const jugs = s.runtime.jugs.filter((j) => j.home.distanceTo(EWER.center) < 8).map((j) => j.jug.body);
    expect(jugs.length).toBe(2);
    const heights = jugs.map(() => [Infinity, -Infinity]);
    for (let i = 0; i < SLOSH.period * 2 * 60; i++) {
      tick(s);
      jugs.forEach((b, k) => {
        const r = b.position.distanceTo(EWER.center);
        heights[k][0] = Math.min(heights[k][0], r);
        heights[k][1] = Math.max(heights[k][1], r);
      });
    }
    for (const [lo, hi] of heights) {
      expect(hi - lo).toBeGreaterThan(0.25);
      expect(hi).toBeLessThan(EWER.radius + 3);
    }
  });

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
