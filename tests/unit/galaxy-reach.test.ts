// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Quaternion, Vector3 } from "three";
import { color } from "../../src/engine/style";
import { CharacterController, Moves, World, frameQuaternion, type Body, type MoveInput } from "../../src/engine/physics3d";
import { Look } from "../../src/engine/look";
import type { Interact } from "../../src/engine/interact";
import { createKit } from "../../src/worlds/galaxy/kit/art";
import { createRuntime } from "../../src/worlds/galaxy/kit/runtime";
import type { Spot } from "../../src/worlds/galaxy/kit/types";
import { PLAYER } from "../../src/worlds/galaxy/game";
import { RIG, createRig } from "../../src/worlds/galaxy/rig";
import { PLANETS } from "../../src/worlds/galaxy/planets";
import { CRUST, HONEY, ruskRoute } from "../../src/worlds/galaxy/planets/rusk";
import { COURSE, ZONES, deck } from "../../src/worlds/galaxy/planets/gust";
import { BREATH, breath } from "../../src/worlds/galaxy/planets/gust-wind";
import { ARCS, BEAT, RING, TILES, ringAt, tileFill, tileOn, tileWarn } from "../../src/worlds/galaxy/planets/hoop";
const MID = (RING.inside + RING.outside) / 2;
import { toward } from "../../src/worlds/galaxy/kit/place";
import { CUBE, HOOP, RUSK } from "../../src/worlds/galaxy/layout";
import { INK, MOONLET, inkRoute } from "../../src/worlds/galaxy/planets/inkwell";
import { ARRIVE, BOTTOM, LANE_CELLS, ONWARD, SAFE_PATH, THORNY, armAt, laneSpot, DIE, PILLAR, PILLAR_AT, SWEEP, SWEEPER, TOP, onCube } from "../../src/worlds/galaxy/planets/cube";

function setup(reduced = false) {
  const world = new World({ gravity: [] });
  const character = new CharacterController(world, { position: new Vector3(0, 6, 0), ...PLAYER });
  const moves = new Moves(character);
  const interact = { register: () => () => undefined } as unknown as Interact;
  const lit = new Set<string>();
  const glints = new Set<string>();
  const scene = new Group();
  const runtime = createRuntime({
    world,
    scene,
    kit: createKit(),
    reduced,
    character,
    moves,
    interact,
    look: new Look(),
    planets: PLANETS,
    lit,
    glints,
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
  return { world, character, moves, runtime, lit, glints, scene };
}

type S = ReturnType<typeof setup>;
const idle: MoveInput = { x: 0, z: 0, run: false, jump: false, crouch: false };
const flat = new Vector3();

function tick(s: S, input: MoveInput = idle) {
  s.character.input = { ...input };
  s.moves.input(input);
  s.world.fixedStep();
}

const run = (s: S, seconds: number, input: MoveInput = idle) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) tick(s, input);
};

const wait = (s: S, until: () => boolean, seconds = 10) => {
  for (let i = 0; i < seconds * 60; i++) {
    if (until()) return true;
    tick(s);
  }
  return false;
};

const off = (s: S, to: Vector3) => flat.copy(to).sub(s.character.feet).projectOnPlane(s.character.up).length();

function face(s: S, to: Vector3) {
  const c = s.character;
  const d = to.clone().sub(c.body.position).projectOnPlane(c.up);
  if (d.lengthSq() < 1e-6) return;
  d.normalize();
  c.yaw = Math.atan2(c.forward.clone().cross(d).dot(c.up), c.forward.dot(d));
}

interface Leg {
  to: Vector3;
  jump?: number;
  run?: boolean;
  steerAfter?: number;
  seconds?: number;
  near?: number;
}

function go(s: S, leg: Leg) {
  let away = false;
  const n = (leg.seconds ?? 4) * 60;
  for (let i = 0; i < n; i++) {
    const t = i / 60;
    face(s, leg.to);
    const steer = t >= (leg.steerAfter ?? 0) && off(s, leg.to) > 0.25;
    const jump = leg.jump !== undefined && t < leg.jump;
    tick(s, { x: 0, z: steer ? 1 : 0, run: !!leg.run, jump, crouch: false });
    if (s.runtime.dying) return false;
    if (!s.character.grounded) away = true;
    if ((leg.jump === undefined || away) && s.character.grounded && off(s, leg.to) < (leg.near ?? 0.6) && t > 0.05) return true;
  }
  return false;
}

const start = (s: S, planet: string, spot: Spot) => {
  s.runtime.last = planet;
  s.runtime.land(spot);
  run(s, 0.5);
};

const crumbsOf = (s: S, name: string) => s.world.bodies.filter((b) => b.name === name);
const bodyAt = (s: S, name: string, at: Vector3) => s.world.bodies.find((b) => b.name === name && b.position.distanceTo(at) < 0.6);

describe("the reach", () => {
  it("blows outward on Gust only while the planet breathes out, and pushes you when it starts", () => {
    const s = setup();
    const g = new Vector3();
    const inA = ZONES.a.getCenter(new Vector3());
    const gusting = () => breath(s.runtime.t, false) > 0.99;
    const calm = () => breath(s.runtime.t, false) === 0;
    expect(wait(s, gusting)).toBe(true);
    s.world.gravityAt(inA, g);
    expect(g.x).toBeLessThan(-5);
    expect(wait(s, calm)).toBe(true);
    s.world.gravityAt(inA, g);
    expect(Math.abs(g.x)).toBeLessThan(1e-6);
    s.world.gravityAt(COURSE.start.at.clone().add(new Vector3(0, 1, 0)), g);
    expect(Math.abs(g.x)).toBeLessThan(1e-6);

    const drop = (onset: boolean) => {
      const w = setup();
      const above = deck(-11, 1, 3);
      const phase = onset ? (p: number) => p > BREATH.calm - 0.05 && p < BREATH.calm : (p: number) => p > 0.2 && p < 0.3;
      expect(wait(w, () => phase(w.runtime.t % BREATH.period))).toBe(true);
      w.runtime.last = "gust";
      w.character.teleport(above.at, above.up);
      run(w, 0.7);
      return w.character.feet.x - above.at.x;
    };
    expect(Math.abs(drop(false))).toBeLessThan(0.05);
    expect(drop(true)).toBeLessThan(-0.5);
  });

  it("holds you on the windy bridge, then drops the tiles past it", () => {
    const s = setup();
    start(s, "gust", COURSE.start);
    expect(wait(s, () => breath(s.runtime.t, false) > 0.99)).toBe(true);
    for (const t of COURSE.bridge) expect(go(s, { to: t.at })).toBe(true);
    run(s, 3);
    expect(s.character.grounded).toBe(true);
    expect(s.runtime.dying).toBe(false);
    expect(go(s, { to: COURSE.tiles[0].at, jump: 0.12 })).toBe(true);
    run(s, 1.5);
    expect(s.runtime.dying || !s.character.grounded).toBe(true);
  });

  it("lifts you over the vent to the ledge only during a breath", () => {
    const jumpFrom = (gust: boolean, high: boolean, reduced = false) => {
      const s = setup(reduced);
      start(s, "gust", COURSE.vent);
      expect(wait(s, () => (gust ? breath(s.runtime.t, reduced) > 0.99 : breath(s.runtime.t, reduced) === 0 && s.runtime.t % BREATH.period < 0.5))).toBe(true);
      const y0 = s.character.feet.y;
      let top = 0;
      for (let i = 0; i < 120; i++) {
        tick(s, { ...idle, jump: i < 40 || (high && i > 45 && i < 50), crouch: high && i < 3 });
        top = Math.max(top, s.character.feet.y - y0);
      }
      return top;
    };
    const ledge = COURSE.ledge.at.y - COURSE.vent.at.y;
    expect(jumpFrom(false, false)).toBeLessThan(ledge - 3);
    expect(jumpFrom(false, true)).toBeLessThan(ledge - 0.4);
    expect(jumpFrom(true, false)).toBeGreaterThan(ledge + 1);
    expect(jumpFrom(true, false, true)).toBeGreaterThan(ledge + 1);
  });

  it("fires you off the bellows only when you pound it", () => {
    const peak = (pound: boolean, high: boolean) => {
      const s = setup();
      start(s, "gust", deck(-15, -2.6, 1));
      expect(go(s, { to: COURSE.bellows.at, seconds: 1, near: 0.2 })).toBe(true);
      const y0 = COURSE.bellows.at.y;
      let top = -Infinity;
      for (let i = 0; i < 200; i++) {
        tick(s, { ...idle, jump: i < 20 || (!pound && i > 40 && i < 44), crouch: (high && i < 2) || (pound && i === 24) });
        top = Math.max(top, s.character.feet.y - y0);
      }
      return top;
    };
    const summit = COURSE.summit.at.y - COURSE.bellows.at.y;
    expect(peak(false, false)).toBeLessThan(summit - 1);
    expect(peak(false, true)).toBeLessThan(summit - 1);
    expect(peak(true, false)).toBeGreaterThan(summit + 1);
  });

  it("reaches the Gust mastery beacon by scripted input", () => {
    const s = setup();
    start(s, "gust", s.runtime.spotOf("gust:vane"));
    const calmStart = () => {
      const p = s.runtime.t % BREATH.period;
      return p > 0.05 && p < 0.1;
    };
    expect(wait(s, calmStart)).toBe(true);
    COURSE.bridge.forEach((t, i) => expect(go(s, { to: t.at }), `bridge ${i}`).toBe(true));
    expect(wait(s, calmStart)).toBe(true);
    COURSE.tiles.forEach((t, i) => expect(go(s, { to: t.at, jump: 0.12 }), `tile ${i}`).toBe(true));
    expect(go(s, { to: COURSE.rest.at, jump: 0.12 })).toBe(true);
    expect(s.runtime.checkpoint).toBe("gust:c1");
    expect(go(s, { to: COURSE.vent.at })).toBe(true);
    expect(wait(s, () => breath(s.runtime.t, false) > 0.99)).toBe(true);
    expect(go(s, { to: deck(-11, 10.4, 6).at, jump: 0.8, steerAfter: 0.75, seconds: 4 })).toBe(true);
    expect(s.runtime.checkpoint).toBe("gust:c2");
    expect(go(s, { to: deck(-15, 10.4, 6).at })).toBe(true);
    expect(wait(s, calmStart)).toBe(true);
    for (const t of COURSE.runway) expect(go(s, { to: t.at })).toBe(true);
    expect(go(s, { to: COURSE.landing.at, jump: 0.6, seconds: 3 })).toBe(true);
    expect(go(s, { to: deck(-15, -2.2, 1).at })).toBe(true);
    expect(s.runtime.checkpoint).toBe("gust:c3");
    expect(wait(s, calmStart)).toBe(true);
    expect(go(s, { to: COURSE.bellows.at, near: 0.2 })).toBe(true);
    for (let i = 0; i < 24; i++) tick(s, { ...idle, jump: i < 20, crouch: i === 23 });
    expect(go(s, { to: COURSE.summit.at, steerAfter: 0.9, seconds: 3 })).toBe(true);
    expect(go(s, { to: deck(-15.8, -6.6, 8).at })).toBe(true);
    expect(s.lit.has("gust")).toBe(true);
    expect(s.runtime.dying).toBe(false);
    expect(s.glints.size).toBeGreaterThanOrEqual(2);
  });

});

describe("inkwell", () => {
  const corridor = (from: number, to: number) => {
    const route = inkRoute();
    const mid = (INK.rows[0] + INK.rows[1]) / 2;
    const steps = Math.ceil(Math.abs(to - from) / 0.4);
    return Array.from({ length: steps + 1 }, (_, k) => route.at(mid, from + ((to - from) * k) / steps).at);
  };

  it("hedges the straight walk to the far pole with thorns", () => {
    const s = setup();
    const route = inkRoute();
    start(s, "inkwell", s.runtime.spotOf("inkwell:wick"));
    let died = false;
    for (const theta of [0.6, 1.2, 1.6, 2.0, 2.4]) {
      if (!go(s, { to: route.at(theta, route.gaps[0] + 1.1).at, seconds: 4 })) {
        died = s.runtime.dying;
        break;
      }
    }
    expect(died).toBe(true);
    expect(s.runtime.deathReason).toMatch(/^inkwell:thistle/);
  });

  it("threads both gaps in the dark to the moonlet's track", () => {
    const s = setup();
    const route = inkRoute();
    start(s, "inkwell", s.runtime.spotOf("inkwell:wick"));
    const legs = [route.at(0.8, route.gaps[0]).at, route.at(INK.rows[0], route.gaps[0]).at, ...corridor(route.gaps[0], route.gaps[1]), route.at(INK.rows[1], route.gaps[1]).at, route.at(2.4, route.gaps[1]).at];
    legs.forEach((to, k) => expect(go(s, { to, seconds: 5 }), `leg ${k}`).toBe(true));
    expect(s.runtime.checkpoint).toBe("inkwell:c0");
    expect(s.runtime.dying).toBe(false);
  });

  it("catches a high jump on the passing moonlet, not a plain one, and lights the lamp on top", () => {
    const jumpUnder = (high: boolean) => {
      const s = setup();
      const route = inkRoute();
      const a = Math.PI / 2;
      start(s, "inkwell", route.track(a));
      const overhead = (a / (Math.PI * 2)) * MOONLET.period + MOONLET.period;
      expect(wait(s, () => s.runtime.t > overhead - 0.6, 20)).toBe(true);
      for (let i = 0; i < 150; i++) tick(s, { ...idle, crouch: high && i < 4, jump: i >= 2 && i < 40 });
      run(s, 0.5);
      return { s, route, onMoon: s.character.feet.distanceTo(route.moonAt(s.runtime.t)) < MOONLET.radius + 0.3 };
    };
    expect(jumpUnder(false).onMoon).toBe(false);
    const { s, route, onMoon } = jumpUnder(true);
    expect(onMoon).toBe(true);
    expect(s.lit.has("inkwell")).toBe(false);
    for (let i = 0; i < 8 * 60 && !s.lit.has("inkwell"); i++) {
      const moon = route.moonAt(s.runtime.t);
      face(s, moon.clone().addScaledVector(moon.clone().sub(route.c).normalize(), MOONLET.radius));
      tick(s, { ...idle, z: 1 });
    }
    expect(s.lit.has("inkwell")).toBe(true);
    expect(s.runtime.dying).toBe(false);
  });
});

describe("the cube", () => {
  const stand = (s: S, spot: Spot) => start(s, "cube", spot);
  const count = (s: S) => s.runtime.status().cubeSwitches as number;

  it("presses the switch by the arrival when you walk onto it", () => {
    const s = setup();
    stand(s, s.runtime.spotOf("cube"));
    expect(count(s)).toBe(0);
    expect(go(s, { to: onCube(ARRIVE, 1.8, 1.4).at, near: 0.3 })).toBe(true);
    expect(count(s)).toBe(1);
  });

  it("shows a pressed pad as a gold cap standing above its rim", () => {
    const s = setup();
    stand(s, s.runtime.spotOf("cube"));
    const pad = onCube(ARRIVE, 1.8, 1.4);
    expect(go(s, { to: pad.at, near: 0.3 })).toBe(true);
    expect(count(s)).toBe(1);
    s.scene.updateMatrixWorld(true);
    const parts: Mesh[] = [];
    s.scene.traverse((o) => {
      if (o instanceof Mesh && o.visible && !(o.parent instanceof Mesh) && o.getWorldPosition(new Vector3()).distanceTo(pad.at) < 0.3) parts.push(o);
    });
    const top = (m: Mesh) => {
      const p = m.geometry.getAttribute("position");
      let most = -Infinity;
      for (let i = 0; i < p.count; i++) most = Math.max(most, new Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).sub(pad.at).dot(pad.up));
      return most;
    };
    const cap = parts.find((m) => m.material instanceof MeshBasicMaterial)!;
    const rim = parts.find((m) => m !== cap)!;
    expect(parts).toHaveLength(2);
    expect((cap.material as MeshBasicMaterial).color.getHex()).toBe(color("gold").getHex());
    expect(top(cap) - top(rim)).toBeGreaterThan(0.02);
  });

  it("needs a high jump onto the tower, where a plain jump falls short", () => {
    const top = (high: boolean) => {
      const s = setup();
      stand(s, onCube(BOTTOM, 0, 1.5));
      face(s, onCube(BOTTOM, 0, 4).at);
      for (let i = 0; i < 90; i++) tick(s, { ...idle, z: i > 12 && i < 40 ? -1 : 0, crouch: high && i < 4, jump: i >= 2 && i < 40 });
      run(s, 1);
      return count(s);
    };
    expect(top(false)).toBe(0);
    expect(top(true)).toBe(1);
  });

  it("kills you in the sweeper's path and presses the drum when you jump onto it", () => {
    const s = setup();
    s.runtime.last = "cube";
    s.runtime.land(onCube(SWEEPER, 0, 2.2));
    expect(wait(s, () => s.runtime.dying, SWEEP.period)).toBe(true);
    expect(s.runtime.deathReason).toMatch(/^cube:sweeper/);
    const drum = (jump: boolean) => {
      const w = setup();
      const from = onCube(SWEEPER, 0, SWEEP.hub + 0.9);
      w.runtime.last = "cube";
      const out = toward(onCube(SWEEPER).at, from.at);
      expect(wait(w, () => Math.abs(armAt(w.runtime.t).dot(out)) < 0.1)).toBe(true);
      w.runtime.land(from);
      go(w, { to: onCube(SWEEPER).at, jump: jump ? 0.4 : undefined, near: 0.3, seconds: 1.5 });
      run(w, 0.3);
      return { switches: count(w), dead: w.runtime.dying || w.runtime.deathReason !== "" };
    };
    expect(drum(true)).toEqual({ switches: 1, dead: false });
  });

  it("catches a high jump from the pillar on the die, but not a plain one", () => {
    const leap = (high: boolean) => {
      const s = setup();
      stand(s, onCube(TOP, PILLAR_AT[0], PILLAR_AT[1], PILLAR.high));
      expect(wait(s, () => {
        const p = s.runtime.t % DIE.period;
        return p > DIE.period - 0.45 && p < DIE.period - 0.4;
      })).toBe(true);
      for (let i = 0; i < 100; i++) tick(s, { ...idle, crouch: high && i < 4, jump: i >= 2 && i < 40 });
      run(s, 1.5);
      return s.character.ground?.body.name;
    };
    expect(leap(false)).not.toBe("cube-die");
    expect(leap(true)).toBe("cube-die");
  });

  it("walks the die round to its switch, then drops you home off its underside", () => {
    const s = setup();
    stand(s, onCube(TOP, PILLAR_AT[0], PILLAR_AT[1], PILLAR.high));
    expect(wait(s, () => {
      const p = s.runtime.t % DIE.period;
      return p > DIE.period - 0.45 && p < DIE.period - 0.4;
    })).toBe(true);
    for (let i = 0; i < 100; i++) tick(s, { ...idle, crouch: i < 4, jump: i >= 2 && i < 40 });
    run(s, 1);
    expect(s.character.ground?.body.name).toBe("cube-die");
    const die = s.character.ground!.body;
    const chase = (n: Vector3, seconds: number, near = 0.35) => {
      const to = () => die.position.clone().addScaledVector(n, DIE.half);
      for (let i = 0; i < seconds * 60; i++) {
        face(s, to());
        tick(s, { ...idle, z: off(s, to()) > near ? 0.7 : 0 });
        if (s.runtime.dying) return false;
        if (off(s, to()) < near && s.character.grounded && s.character.up.dot(n) > 0.9) return true;
      }
      return false;
    };
    const before = count(s);
    expect(chase(ARRIVE, 4)).toBe(true);
    expect(chase(TOP, 4)).toBe(true);
    expect(count(s)).toBe(before + 1);
    run(s, 0.3);
    s.runtime.land({ at: die.position.clone().addScaledVector(TOP, -DIE.half), up: TOP.clone().negate() });
    run(s, 0.3);
    run(s, 0.3, { ...idle, jump: true });
    run(s, 2);
    expect(s.runtime.dying).toBe(false);
    expect(s.character.ground?.body.name).not.toBe("cube-die");
    expect(s.character.up.dot(TOP)).toBeGreaterThan(0.9);
  });

  it("swings the camera up over the teal pillar instead of into the gnome when you back up to it, and leaves it alone on open floor", () => {
    const hidden: string[] = [];
    const swung: string[] = [];
    const X = new Vector3(1, 0, 0);
    const Yaxis = new Vector3(0, 1, 0);
    for (const d of [0.35, 0.6, 1, 3])
      for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const s = setup();
        stand(s, onCube(TOP, PILLAR_AT[0] + a * (PILLAR.side / 2 + d), PILLAR_AT[1] + c * (PILLAR.side / 2 + d)));
        run(s, 0.3);
        const look = new Look();
        look.pitchRange = [-1.2, 1.0];
        const camera = new PerspectiveCamera(62, 1.6, 0.05, 500);
        const rig = createRig(camera, s.character, s.world, look);
        const mine = (b: Body) => b !== s.character.body && b !== s.character.legs;
        for (let yaw = 0; yaw < 360; yaw += 15)
          for (const pitch of [-1.2, -0.9, -0.6, -0.3, 0, 0.3, 0.6, 1.0]) {
            look.set((yaw * Math.PI) / 180, pitch);
            rig.update(1 / 60, { alpha: 1, fov: 62, flying: false, sprinting: false, reduced: false, snap: true });
            for (let i = 0; i < 30; i++) rig.update(1 / 60, { alpha: 1, fov: 62, flying: false, sprinting: false, reduced: false });
            const eye = s.character.eye(1, new Vector3());
            const at = `d ${d} side ${a},${c} yaw ${yaw} pitch ${pitch}`;
            const ndc = eye.clone().project(camera);
            const inside = s.world.clearance(camera.position, RIG.ball - 0.05, mine, new Vector3()).distanceTo(camera.position) > 1e-4;
            if (camera.position.distanceTo(eye) <= RIG.hide || Math.abs(ndc.x) > 1 || Math.abs(ndc.y) > 1 || inside) hidden.push(`${at}: ${camera.position.distanceTo(eye).toFixed(2)} m from the eye`);
            const plain = frameQuaternion(s.character.up, s.character.forward).multiply(new Quaternion().setFromAxisAngle(Yaxis, look.yaw)).multiply(new Quaternion().setFromAxisAngle(X, pitch));
            if (d === 3 && camera.quaternion.angleTo(plain) > 0.01) swung.push(at);
          }
      }
    expect(hidden).toEqual([]);
    expect(swung).toEqual([]);
  });

  it("threads the thorn lane to its switch, which sinks the thorns, and pricks you if you cut across", () => {
    const cut = setup();
    stand(cut, laneSpot(LANE_CELLS[0][0], LANE_CELLS[0][1]));
    expect(go(cut, { to: laneSpot(0, 0).at, seconds: 3 })).toBe(false);
    expect(cut.runtime.deathReason).toMatch(/^cube:thistle/);
    const s = setup();
    stand(s, laneSpot(LANE_CELLS[0][0], LANE_CELLS[0][1]));
    for (const [i, j] of LANE_CELLS.slice(1)) expect(go(s, { to: laneSpot(i, j).at, near: 0.25 }), `${i},${j}`).toBe(true);
    expect(count(s)).toBe(1);
    expect(go(s, { to: laneSpot(4, 4).at, seconds: 3 }), "the pressed switch sinks the thorns").toBe(true);
    expect(s.runtime.dying).toBe(false);
  });

  it("lets you walk off the arrival face over its plain edges and along the seafoam path, while the thorn edge pricks", () => {
    const cross = (n: Vector3, from: [number, number], to: [number, number]) => {
      const s = setup();
      stand(s, onCube(ARRIVE, ...from));
      const ok = go(s, { to: onCube(n, ...to).at, near: 0.3, seconds: 6 });
      run(s, 1);
      return { ok, dead: s.runtime.dying || s.runtime.deathReason !== "", on: s.character.up.dot(n) > 0.9 };
    };
    expect(cross(TOP, [3.5, 0], [3, 0]), "over the top edge").toEqual({ ok: true, dead: false, on: true });
    expect(cross(BOTTOM, [-3.5, 0], [3, 0]), "over the bottom edge").toEqual({ ok: true, dead: false, on: true });
    expect(cross(THORNY, [0, -3.5], [0, 3]), "over the thorn edge").toMatchObject({ ok: false, dead: true });
    const s = setup();
    stand(s, s.runtime.spotOf("cube"));
    for (const [n, a, c] of SAFE_PATH) expect(go(s, { to: onCube(n, a, c).at, near: 0.3 }), `path tile ${a},${c}`).toBe(true);
    run(s, 1);
    expect(s.runtime.deathReason).toBe("");
    expect(s.character.up.dot(TOP)).toBeGreaterThan(0.9);
  });

  it("lights a tally lamp by the arrival and puts out a pad's beam for each pad pressed", () => {
    const s = setup();
    stand(s, s.runtime.spotOf("cube"));
    const gold = color("gold").getHex();
    const lit = () => s.scene.getObjectByName("cube-tally-lamps")!.children.map((m) => ((m as Mesh).material as MeshBasicMaterial).color.getHex() === gold);
    const beams = () => {
      const out: boolean[] = [];
      s.scene.traverse((o) => o.name === "cube-beam" && out.push(o.visible));
      return out;
    };
    expect(lit()).toEqual([false, false, false, false, false, false]);
    expect(beams()).toEqual([true, true, true, true, true, true]);
    expect(go(s, { to: onCube(ARRIVE, 1.8, 1.4).at, near: 0.3 })).toBe(true);
    expect(count(s)).toBe(1);
    expect(lit()).toEqual([true, false, false, false, false, false]);
    expect(beams().filter((v) => v).length).toBe(5);
  });

  it("keeps the cage lamp locked until every switch is down", () => {
    const s = setup();
    const lamp = s.runtime.beacons.find((b) => b.id === "cube")!;
    stand(s, onCube(ONWARD, 0, 2.2));
    expect(go(s, { to: lamp.spot.at, seconds: 2 })).toBe(false);
    expect(s.lit.has("cube")).toBe(false);
    const plates = s.world.bodies.filter((b) => b.name === "cube-switch");
    expect(plates.length).toBe(5);
    for (const p of plates) {
      s.runtime.land({ at: p.position.clone().addScaledVector(s.world.gravityAt(p.position).normalize(), -0.1), up: s.world.gravityAt(p.position).normalize().negate() });
      run(s, 0.4);
    }
    expect(count(s)).toBe(5);
    expect(s.runtime.status().cubeOpen).toBe(false);
  });
});

describe("hoop", () => {
  const onRing = (s: S, under = false) => {
    const d = s.character.feet.clone().sub(HOOP.center);
    const r = Math.hypot(d.x, d.z);
    return s.character.grounded && r > RING.inside && r < RING.outside && Math.abs(d.y - (under ? -1 : 1) * RING.thick / 2) < 0.1;
  };

  it("lands you on the core, where the mushroom tosses you up onto the ring, and its inner edge drops you back", () => {
    const s = setup();
    start(s, "hoop", s.runtime.spotOf("hoop"));
    expect(s.character.feet.distanceTo(HOOP.center)).toBeLessThan(HOOP.radius + 0.3);
    const shroom = s.world.bodies.find((b) => b.name === "hoop-shroom")!;
    const up = s.world.gravityAt(shroom.position).normalize().negate();
    s.runtime.land({ at: shroom.position.clone().addScaledVector(up, 1.2), up });
    run(s, 4);
    expect(s.runtime.dying).toBe(false);
    expect(onRing(s)).toBe(true);
    start(s, "hoop", s.runtime.spotOf("hoop"));
    for (let i = 0; i < 240 && (i < 10 || s.character.grounded); i++) {
      face(s, shroom.position);
      tick(s, { ...idle, z: 1, run: true });
    }
    run(s, 4);
    expect(s.runtime.dying, "running onto the mushroom still lands you on the ring").toBe(false);
    expect(onRing(s)).toBe(true);
    start(s, "hoop", ringAt(-0.4, MID));
    expect(go(s, { to: HOOP.center.clone().addScaledVector(new Vector3(0, 1, 0), HOOP.radius), seconds: 6 })).toBe(true);
    expect(s.runtime.dying).toBe(false);
  });

  it("tosses you onto the ring the first time you land anywhere on the mushroom or walk onto it from any side", () => {
    const shroomOf = (s: S) => s.world.bodies.find((b) => b.name === "hoop-shroom")!;
    const tries: string[] = [];
    for (const how of ["walk", "jump"] as const)
      for (const side of how === "walk" ? [-0.6, -0.3, 0, 0.3, 0.6] : [-0.8, -0.4, 0, 0.4, 0.8])
        for (const from of [0, Math.PI / 2, Math.PI]) {
          const s = setup();
          start(s, "hoop", s.runtime.spotOf("hoop"));
          const shroom = shroomOf(s);
          const up = s.world.gravityAt(shroom.position).normalize().negate();
          const ahead = new Vector3(1, 0, 0).projectOnPlane(up).normalize().applyAxisAngle(up, from);
          const across = ahead.clone().cross(up);
          const d = up.clone().applyAxisAngle(across, -0.75);
          start(s, "hoop", { at: HOOP.center.clone().addScaledVector(d, HOOP.radius), up: d });
          const target = shroom.position.clone().addScaledVector(across, side);
          let boosts = 0;
          s.moves.on((e) => e.kind === "boost" && boosts++);
          let jumped = false;
          for (let i = 0; i < 60 * 3 && !boosts; i++) {
            face(s, target);
            const gap = off(s, target);
            const jump = how === "jump" && !jumped && gap < 1.4 && s.character.grounded;
            if (jump) jumped = true;
            tick(s, { ...idle, z: 1, jump });
          }
          run(s, 2.5);
          if (boosts !== 1 || !onRing(s) || s.runtime.dying) tries.push(`${how} from ${from.toFixed(2)} side ${side}: ${boosts} boosts, on ring ${onRing(s)}`);
        }
    expect(tries).toEqual([]);
  });

  it("drops you into the gap when the beat takes your tile away", () => {
    const s = setup();
    const t0 = TILES[0];
    s.runtime.last = "hoop";
    expect(wait(s, () => tileOn(t0.group, s.runtime.t) && !tileOn(1 - t0.group, s.runtime.t))).toBe(true);
    s.runtime.land(ringAt(t0.angle, t0.r));
    expect(wait(s, () => s.runtime.dying, BEAT.period)).toBe(true);
    expect(s.runtime.deathReason).toMatch(/^hoop:gap/);
  });

  it("fills a tile in right before it goes solid, for as long as a full jump is in the air, and a full jump taken while it fills lands on it", () => {
    const s = setup();
    const t0 = TILES[0];
    const at = ringAt(t0.angle, t0.r).at;
    const air = (hold: number) => {
      start(s, "hoop", ringAt(0.84, MID));
      run(s, 0.5);
      let left = -1;
      for (let i = 0; i < 200; i++) {
        tick(s, { ...idle, jump: i < hold });
        if (left < 0 && !s.character.grounded) left = i;
        if (left >= 0 && i > left + 3 && s.character.grounded) return i - left;
      }
      return -1;
    };
    const cut = air(27);
    const full = air(90);
    const frame = (input: MoveInput = idle) => {
      tick(s, input);
      s.runtime.frame(1 / 60, new Vector3());
    };
    start(s, "hoop", ringAt(0.5, MID));
    s.scene.updateMatrixWorld(true);
    const parts: Mesh[] = [];
    s.scene.traverse((o) => {
      if (o instanceof Mesh && !(o.parent instanceof Mesh) && o.getWorldPosition(new Vector3()).distanceTo(at) < 0.3) parts.push(o);
    });
    const fill = parts.find((m) => m.material instanceof MeshBasicMaterial && m.material.transparent && m.material.color.getHex() !== color("starlight").getHex())!;
    const solid = () => s.world.bodies.some((b) => b.name === "hoop-tile" && b.position.distanceTo(at) < 0.3);
    const runs: number[] = [];
    let n = 0;
    for (let i = 0; i < 60 * BEAT.period * 3; i++) {
      frame();
      if (fill.visible) {
        expect(solid()).toBe(false);
        if (n === 0 && i === 0) n = -Infinity;
        n++;
        continue;
      }
      if (n > 0) {
        expect(solid(), "the filling look gives way to solid").toBe(true);
        runs.push(n);
      }
      n = 0;
    }
    expect(runs.length).toBeGreaterThanOrEqual(2);
    for (const r of runs) {
      expect(r).toBeGreaterThanOrEqual(cut);
      expect(r).toBeLessThanOrEqual(full);
    }
    for (const late of [false, true]) {
      start(s, "hoop", ringAt(0.84, MID));
      for (let i = 0; i < 60 * BEAT.period * 2 && !(fill.visible && (!late || tileFill(t0.group, s.runtime.t + 1 / 60) === null)); i++) frame();
      expect(fill.visible).toBe(true);
      let landed = false;
      for (let i = 0; i < 180 && !landed && !s.runtime.dying; i++) {
        face(s, at);
        frame({ ...idle, z: off(s, at) > 0.5 ? 1 : 0, jump: i < 90 });
        landed = i > 5 && s.character.grounded;
      }
      expect(s.character.ground?.body?.name, late ? "jumped as it finished filling" : "jumped as it started filling").toBe("hoop-tile");
      run(s, 0.3);
      expect(s.runtime.dying).toBe(false);
    }
  });

  it("warns before a tile fades in reduced motion with a steady look unlike solid or filling, and keeps the flicker in full motion", () => {
    const t0 = TILES[0];
    const at = ringAt(t0.angle, t0.r).at;
    const phase = (t: number) => (tileWarn(t0.group, t) ? "warn" : tileOn(t0.group, t) ? "steady" : tileFill(t0.group, t) !== null ? "fill" : "gone");
    const looks = (reduced: boolean) => {
      const s = setup(reduced);
      start(s, "hoop", ringAt(0.5, MID));
      s.scene.updateMatrixWorld(true);
      const parts: Mesh[] = [];
      s.scene.traverse((o) => {
        if (o instanceof Mesh && !(o.parent instanceof Mesh) && o.getWorldPosition(new Vector3()).distanceTo(at) < 0.3) parts.push(o);
      });
      const look = () =>
        parts
          .filter((m) => m.visible)
          .map((m) => `${(m.material as MeshBasicMaterial).color.getHex()}:${(m.material as MeshBasicMaterial).opacity}`)
          .sort()
          .join(",");
      const seen: Record<string, Set<string>> = { steady: new Set(), warn: new Set(), fill: new Set(), gone: new Set() };
      for (let i = 0; i < 60 * BEAT.period * 2; i++) {
        tick(s);
        s.runtime.frame(1 / 60, new Vector3());
        const t = s.runtime.t;
        if (phase(t - 1 / 60) === phase(t) && phase(t + 1 / 60) === phase(t)) seen[phase(t)].add(look());
      }
      return seen;
    };
    const calm = looks(true);
    expect(calm.steady.size).toBe(1);
    expect(calm.warn.size, "one steady warning look, no motion").toBe(1);
    const [warn] = [...calm.warn];
    expect(warn).not.toBe([...calm.steady][0]);
    expect(warn).not.toBe("");
    expect(calm.fill.has(warn), "the warning isn't the filling look").toBe(false);
    const full = looks(false);
    const [steady] = [...full.steady];
    expect([...full.warn].sort()).toEqual(["", steady].sort());
  });

  it("hops the beat tiles in time to the far landing", () => {
    const s = setup();
    start(s, "hoop", ringAt(ARCS.beat[0] - 0.12, TILES[0].r));
    let group = 1;
    for (const [k, tl] of [...TILES, { angle: ARCS.far[0] + 0.15, r: MID, group: 0 }].entries()) {
      const next = tl.group;
      expect(wait(s, () => !tileOn(next, s.runtime.t - 1 / 60) && tileOn(next, s.runtime.t), BEAT.period + 0.2), `beat ${k}`).toBe(true);
      expect(go(s, { to: ringAt(tl.angle, tl.r).at, jump: 0.2, near: 0.7, seconds: 1.4 }), `tile ${k}`).toBe(true);
      group = next;
    }
    expect(group).toBe(0);
    expect(s.runtime.dying).toBe(false);
  });

  it("walks you over the far rim onto the underside, to the lamp", () => {
    const s = setup();
    const lamp = s.runtime.beacons.find((b) => b.id === "hoop")!;
    start(s, "hoop", ringAt(3.1, MID));
    face(s, ringAt(3.1, RING.outside + 3).at);
    let under = false;
    for (let i = 0; i < 240 && !under; i++) {
      tick(s, { ...idle, z: 0.6 });
      under = onRing(s, true);
    }
    expect(under).toBe(true);
    expect(go(s, { to: lamp.spot.at, seconds: 3 })).toBe(true);
    expect(s.lit.has("hoop")).toBe(true);
  });

  it("has nothing past the start of the ring but space", () => {
    const s = setup();
    start(s, "hoop", ringAt(ARCS.intro[0] + 0.15, MID));
    expect(go(s, { to: ringAt(ARCS.intro[0] - 0.6, MID).at, seconds: 3 })).toBe(false);
    expect(s.runtime.dying).toBe(true);
  });
});

describe("rusk", () => {
  const honeyAt = (d: Vector3) => ({ at: RUSK.center.clone().addScaledVector(d, RUSK.radius), up: d.clone() });

  it("holds you in its honey, slow and low, and drowns you if you stay", () => {
    const s = setup();
    const route = ruskRoute();
    start(s, "rusk", route.cell(0));
    s.runtime.land(honeyAt(route.dirAt(2 * route.ground)));
    run(s, 0.3);
    expect(s.runtime.status().ruskStuck).toBe(true);
    expect(s.character.o.speed).toBeLessThan(PLAYER.speed * 0.5);
    expect(go(s, { to: route.cell(3).at, jump: 0.3, seconds: 1.8 })).toBe(true);
    expect(s.runtime.status().ruskStuck).toBe(false);
    expect(s.character.o.speed).toBe(PLAYER.speed);
    s.runtime.land(honeyAt(route.dirAt(8 * route.ground)));
    expect(wait(s, () => s.runtime.dying, HONEY.sink + 0.6)).toBe(true);
    expect(s.runtime.deathReason).toMatch(/^rusk:honey/);
  });

  it("leaves every crumb stair clear of the ledge plates, the first ledge row a stair step past the top stair", () => {
    const route = ruskRoute();
    const base = RUSK.radius + CRUST.top;
    const half = (CRUST.cell - 0.02) / 2;
    const ledgeRho = base + route.high;
    const angle = (a: Vector3, b: Vector3) => Math.atan2(a.clone().cross(b).dot(route.axis), a.dot(b));
    const last = route.stairs[route.stairs.length - 1];
    for (const st of route.stairs)
      for (const i of [-1, 0]) {
        const gap = angle(route.dirAt(st.phi), route.ledge(i).up) - half / (base + st.h) - half / ledgeRho;
        expect(gap, `stair at ${st.h} against ledge row ${i}`).toBeGreaterThan(0);
      }
    expect(angle(route.dirAt(last.phi), route.ledge(-1).up) * ledgeRho).toBeCloseTo(CRUST.step, 6);
  });

  it("crosses the moat, the crumbling stones and the stairs to the ledge", () => {
    const s = setup();
    const route = ruskRoute();
    start(s, "rusk", route.cell(-1, 1));
    const legs: Leg[] = [
      { to: route.cell(1).at },
      { to: route.cell(3).at, jump: 0.2 },
      { to: route.cell(4, 1).at },
      { to: route.cell(5).at },
      ...[7, 9, 11].map((i) => ({ to: route.cell(i).at, jump: 0.2 })),
      { to: route.cell(13).at, jump: 0.2 },
      ...route.stairs.map((st) => ({ to: route.point(st.phi, st.h).at, jump: 0.3 })),
      { to: route.ledge(-1).at, jump: 0.3 },
      { to: route.ledge(-1, -1).at },
    ];
    legs.forEach((leg, k) => {
      expect(go(s, leg), `leg ${k}`).toBe(true);
      if (k === 3) expect(s.runtime.checkpoint).toBe("rusk:c0");
    });
    expect(s.runtime.checkpoint).toBe("rusk:c1");
    expect(s.runtime.dying).toBe(false);
  });

  it("sticks you to the glazed bar from below, walks you across upside down, and drops you on the summit", () => {
    const s = setup();
    const route = ruskRoute();
    start(s, "rusk", route.ledge(0));
    run(s, 0.6, { ...idle, jump: true });
    run(s, 1.2);
    expect(s.character.grounded).toBe(true);
    expect(s.character.up.dot(route.dirAt(route.top))).toBeLessThan(-0.8);
    const across = route.underside(route.end - 0.05).at;
    for (let i = 0; i < 8 * 60 && off(s, across) > 0.5; i++) {
      face(s, across);
      tick(s, { ...idle, z: 1 });
    }
    expect(off(s, across)).toBeLessThan(0.5);
    expect(s.runtime.dying).toBe(false);
    run(s, 0.3, { ...idle, jump: true });
    run(s, 1.5);
    expect(s.character.up.dot(route.dirAt(route.end))).toBeGreaterThan(0.9);
    expect(go(s, { to: route.summit(0, -1).at })).toBe(true);
    expect(s.lit.has("rusk")).toBe(true);
  });

  it("keeps the summit out of a running long jump from the ledge", () => {
    const s = setup();
    const route = ruskRoute();
    start(s, "rusk", route.ledge(-1));
    face(s, route.summit(0).at);
    run(s, 0.4, { ...idle, z: 1, run: true });
    for (let i = 0; i < 120; i++) tick(s, { ...idle, z: 1, run: true, crouch: i < 3, jump: i < 3 });
    run(s, 2);
    expect(s.character.feet.distanceTo(route.summit(0).at)).toBeGreaterThan(3);
  });
});
