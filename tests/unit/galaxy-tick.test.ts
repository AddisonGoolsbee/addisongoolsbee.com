// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Group, Quaternion, Vector3 } from "three";
import { CharacterController, Grabber, Moves, World, type Body } from "../../src/engine/physics3d";
import type { Interact, Target } from "../../src/engine/interact";
import { Look } from "../../src/engine/look";
import { createKit } from "../../src/worlds/galaxy/kit/art";
import { createRuntime } from "../../src/worlds/galaxy/kit/runtime";
import { PLAYER } from "../../src/worlds/galaxy/game";
import { PLANETS } from "../../src/worlds/galaxy/planets";
import type { Spot } from "../../src/worlds/galaxy/kit/types";
import { on } from "../../src/worlds/galaxy/kit/place";
import { CLOCK, TOWER } from "../../src/worlds/galaxy/planets/tick";
import { offset } from "../../src/worlds/galaxy/planets/tick-gate";
import { TICK } from "../../src/worlds/galaxy/layout";
import { face, flag, leap, pound, run, setup, stand, tick, until, walk, type S } from "./galaxy-c-kit";

const height = (s: S) => s.character.feet.clone().sub(TOWER.top.at).dot(TOWER.axis) + CLOCK.height;

describe("Tick", () => {
  it("raises the practice step while you or a tiny planet weigh down its plate", () => {
    const s = setup();
    stand(s, "tick", TOWER.pad);
    expect(flag(s, "tickStep")).toBe(true);
    stand(s, "tick", on(TICK.center, TICK.radius, TOWER.axis.clone().negate()), TOWER.window.practice + 0.3);
    expect(flag(s, "tickStep")).toBe(false);
    const tiny = s.world.bodies.filter((b) => b.name === "tiny-planet")[0];
    tiny.teleport(TOWER.pad.at.clone().addScaledVector(TOWER.pad.up, 0.4));
    run(s, 1);
    expect(flag(s, "tickStep")).toBe(true);
  });

  it("lays a gold lamp trail from the arrival to the tower's foot, each lamp within 2.6 m of the last and clear of everything you stand on or pick up", () => {
    const s = setup();
    const arrival = s.runtime.spotOf("tick").at;
    const lamps = TOWER.trail.map((t) => t.at);
    const fromAxis = (p: Vector3) => p.clone().sub(TICK.center).projectOnPlane(TOWER.axis).length();
    expect(lamps.length).toBeGreaterThanOrEqual(6);
    expect(lamps[0].distanceTo(arrival)).toBeLessThan(2.2);
    expect(fromAxis(lamps.at(-1)!)).toBeLessThan(CLOCK.half + 2.5);
    lamps.slice(1).forEach((p, i) => {
      expect(p.distanceTo(lamps[i]), `lamp ${i + 1}`).toBeLessThan(2.6);
      expect(p.distanceTo(TOWER.top.at), `lamp ${i + 1}`).toBeLessThan(lamps[i].distanceTo(TOWER.top.at));
    });
    const clear: [Vector3, number][] = [
      [TOWER.pad.at, 1.6],
      [TOWER.button.at, 1.4],
      [TOWER.step.at, 1.6],
      ...TOWER.stairs.map((f) => [f.at, 1.4] as [Vector3, number]),
      ...TOWER.tiny.map((f) => [f.at, 1.4] as [Vector3, number]),
      ...s.runtime.blooms.filter((b) => b.planet === "tick").map((b) => [b.pad.at, 1.6] as [Vector3, number]),
    ];
    for (const p of lamps) {
      for (const [at, gap] of clear) expect(p.distanceTo(at)).toBeGreaterThan(gap);
      expect(s.world.bodies.filter((b) => b.position.distanceTo(p) < 0.6)).toEqual([]);
    }
  });

  it("faces a visitor who lands at the arrival toward the tower", () => {
    const s = setup();
    stand(s, "tick", s.runtime.spotOf("tick"));
    const ahead = TOWER.top.at.clone().sub(s.character.feet).projectOnPlane(s.character.up).normalize();
    expect(s.character.heading().angleTo(ahead)).toBeLessThan(0.05);
  });

  it("hops from the plate onto the step before it fades", () => {
    const s = setup();
    stand(s, "tick", TOWER.pad);
    expect(leap(s, TOWER.step.at)).toBe(true);
    expect(s.character.feet.distanceTo(TOWER.step.at)).toBeLessThan(1);
  });

  it("climbs the stairs to the gallery inside one pound's window", () => {
    const s = setup();
    stand(s, "tick", TOWER.button);
    pound(s);
    const opened = s.runtime.t;
    expect(flag(s, "tickStairs")).toBe(true);
    for (const f of [...TOWER.stairs, TOWER.gallery]) {
      expect(leap(s, f.at, { seconds: 2 }), `stair at ${height(s).toFixed(1)}`).toBe(true);
      walk(s, f.at, 0.4, 1);
    }
    expect(s.runtime.t - opened).toBeLessThan(TOWER.window.stairs);
    expect(height(s)).toBeGreaterThan(CLOCK.gallery - 0.2);
    until(s, opened + TOWER.window.stairs + 0.2);
    expect(flag(s, "tickStairs")).toBe(false);
  });

  it("leaves at least 3 s of the stairs window after the fastest keyboard climb from the pound to the top stair", () => {
    const s = setup();
    const fastest = climb(s, [0, 1, 2, 3].map((to) => ({ to, run: true, delay: to ? 0.1 : 0, hold: 0.1, stop: to === 0 || to === 2 ? 0.6 : 0 })));
    const plain = climb(s, [0, 1, 2, 3].map((to) => ({ to, run: false, delay: 0.25, hold: 0.45, stop: 0 })));
    console.log(`stairs climb, s: fastest ${fastest?.toFixed(2)}, plain ${plain?.toFixed(2)}, window ${TOWER.window.stairs}`);
    expect(fastest).not.toBeNull();
    expect(plain).not.toBeNull();
    expect(TOWER.window.stairs - fastest!).toBeGreaterThanOrEqual(3);
    expect(TOWER.window.stairs - plain!).toBeGreaterThanOrEqual(3);
  });

  it("can't reach the gallery or the crown with a high jump", () => {
    const s = setup();
    stand(s, "tick", { at: offset0(TOWER.gallery.at, 1.6), up: TOWER.axis.clone() });
    leap(s, TOWER.gallery.at, { high: true });
    expect(height(s)).toBeLessThan(CLOCK.gallery - 1);
    stand(s, "tick", { at: offset(TOWER.gallery, 1.1, 0, 0.6), up: TOWER.gallery.up });
    expect(flag(s, "tickWall")).toBe(false);
    leap(s, TOWER.top.at, { high: true });
    expect(height(s)).toBeLessThan(CLOCK.gallery + 0.5);
  });

  it("turns the tower's wall into floor while the gallery plate is weighed, up to the crown", () => {
    const s = setup();
    stand(s, "tick", TOWER.wallPlate);
    expect(flag(s, "tickWall")).toBe(true);
    expect(walk(s, TOWER.top.at, 0.8, TOWER.window.wall)).toBe(true);
    expect(s.lit.has("tick")).toBe(true);
    run(s, TOWER.window.wall + 1);
    expect(flag(s, "tickWall")).toBe(false);
    expect(height(s)).toBeGreaterThan(CLOCK.height - 0.3);
  });

  it("walks up the gallery side of the tower with W held, round the gallery's front edge onto it, then on up the wall to the crown", () => {
    const s = setup();
    const tiny = s.world.bodies.filter((b) => b.name === "tiny-planet")[0];
    tiny.teleport(TOWER.wallPlate.at.clone().addScaledVector(TOWER.wallPlate.up, 0.4));
    run(s, 1);
    expect(flag(s, "tickWall")).toBe(true);
    const out = new Vector3(0, 0, -1).applyQuaternion(TOWER.gallery.q);
    const foot = TICK.center.clone().addScaledVector(TOWER.axis.clone().multiplyScalar(Math.cos(0.3)).addScaledVector(out, Math.sin(0.3)), TICK.radius);
    stand(s, "tick", { at: foot, up: foot.clone().sub(TICK.center).normalize() });
    face(s, TOWER.top.at);
    const inv = TOWER.gallery.q.clone().invert();
    let wall = false;
    let gallery = false;
    let crown = false;
    for (let i = 0; i < 6 * 60 && !crown; i++) {
      tick(s, { z: 1 });
      const c = s.character;
      const l = c.feet.clone().sub(TOWER.gallery.at).applyQuaternion(inv);
      if (c.grounded && c.up.dot(out) > 0.9 && height(s) > 1) wall = true;
      if (wall && c.grounded && c.up.dot(TOWER.axis) > 0.9 && Math.abs(l.x) < CLOCK.galleryHalf && l.y > -0.1 && l.y < 0.8 && -l.z < CLOCK.galleryHalf + 0.3) gallery = true;
      if (gallery && height(s) > CLOCK.height - 0.3) crown = true;
    }
    expect({ wall, gallery, crown }).toEqual({ wall: true, gallery: true, crown: true });
    expect(walk(s, TOWER.top.at, 0.8, 4)).toBe(true);
    expect(s.lit.has("tick")).toBe(true);
  });

  it("holds the wall as floor for as long as a tiny planet sits on the gallery plate", () => {
    const s = setup();
    const tiny = s.world.bodies.filter((b) => b.name === "tiny-planet")[0];
    tiny.teleport(TOWER.wallPlate.at.clone().addScaledVector(TOWER.wallPlate.up, 0.4));
    run(s, 1);
    expect(flag(s, "tickWall")).toBe(true);
    run(s, TOWER.window.wall * 3);
    expect(flag(s, "tickWall")).toBe(true);
    tiny.teleport(on(TICK.center, TICK.radius, TOWER.axis.clone().negate()).at.clone().addScaledVector(TOWER.axis, -0.4));
    run(s, TOWER.window.wall + 0.5);
    expect(flag(s, "tickWall")).toBe(false);
  });

  it("drops you to the ground if the wall goes dark under you", () => {
    const s = setup();
    stand(s, "tick", TOWER.wallPlate);
    const side = TOWER.side.at.clone().addScaledVector(TOWER.axis, -2);
    walk(s, TOWER.gallery.at.clone().addScaledVector(TOWER.side.up, 0), 0.4, 2);
    walk(s, side, 0.6, 3);
    run(s, TOWER.window.wall + 2);
    expect(s.character.feet.distanceTo(TICK.center)).toBeLessThan(TICK.radius + 0.5);
    expect(s.runtime.dying).toBe(false);
  });

  it("lands a deliberately aimed throw from the ground on the gallery plate, which then holds the wall for the climb", () => {
    const s = setup();
    const hand = holder(s);
    const tiny = throwFrom(s, hand, TOWER.frame.spot(0.87, 0), 47);
    run(s, 3);
    expect(onPlate(tiny.position)).toBe(true);
    expect(flag(s, "tickWall")).toBe(true);
    run(s, TOWER.window.wall * 2);
    expect(flag(s, "tickWall")).toBe(true);
    const foot = on(TICK.center, TICK.radius, TOWER.axis.clone().multiplyScalar(Math.cos(0.45)).addScaledVector(TOWER.side.up, Math.sin(0.45)));
    expect(walk(s, foot.at, 0.6, 8)).toBe(true);
    face(s, TOWER.side.at);
    expect(walk(s, TOWER.side.at, 0.6, 8)).toBe(true);
    expect(walk(s, TOWER.top.at, 0.8, 6)).toBe(true);
    expect(s.lit.has("tick")).toBe(true);
  });

  it("catches one unbroken band of aim from 6 to 7 m out and a little to the side", () => {
    const s = setup();
    const hand = holder(s);
    for (const [polar, az, from, to] of [
      [0.8, 0, 49, 56],
      [0.87, 0, 44, 51],
      [0.93, 0, 39, 46],
      [0.87, 0.3, 43, 49],
      [0.87, -0.3, 43, 51],
    ]) {
      for (let deg = from; deg <= to; deg++) {
        const tiny = throwFrom(s, hand, TOWER.frame.spot(polar, az), deg);
        run(s, 3);
        expect(onPlate(tiny.position), `polar ${polar} az ${az} pitch ${deg}`).toBe(true);
      }
    }
  });

  it("misses the gallery plate with an easy flat throw or a lob from the tower's foot", () => {
    const s = setup();
    const hand = holder(s);
    for (const [polar, pitch] of [
      [0.9, 0],
      [0.9, 20],
      [0.8, 10],
      [0.45, 57],
    ]) {
      const tiny = throwFrom(s, hand, TOWER.frame.spot(polar, 0), pitch);
      run(s, 3);
      expect(onPlate(tiny.position), `polar ${polar} pitch ${pitch}`).toBe(false);
    }
  });

  it("carries a tiny planet up the stairs and sets it on the gallery plate", () => {
    const s = setup();
    const hand = holder(s);
    const tiny = s.world.bodies.filter((b) => b.name === "tiny-planet")[2];
    stand(s, "tick", TOWER.button);
    hand.take(tiny);
    pound(s);
    const opened = s.runtime.t;
    expect(flag(s, "tickStairs")).toBe(true);
    for (const f of [...TOWER.stairs, TOWER.gallery]) {
      expect(leap(s, f.at, { seconds: 2 }), `stair at ${height(s).toFixed(1)}`).toBe(true);
      walk(s, f.at, 0.4, 1);
    }
    expect(s.runtime.t - opened).toBeLessThan(TOWER.window.stairs);
    expect(hand.grabber.held).toBe(tiny);
    face(s, TOWER.wallPlate.at);
    hand.pitch = 0;
    run(s, 0.5);
    hand.grabber.release();
    run(s, TOWER.window.wall + 1);
    expect(onPlate(tiny.position)).toBe(true);
    expect(flag(s, "tickWall")).toBe(true);
  });
});

describe("loose things in hand's reach", () => {
  it("offers a tiny planet or a jug only where the grabber will take it", () => {
    const world = new World({ gravity: [] });
    const character = new CharacterController(world, { position: new Vector3(0, 6, 0), ...PLAYER });
    const grabber = new Grabber(world, character.body);
    const eye = new Vector3();
    const targets: Target[] = [];
    const interact = { register: (t: Target) => (targets.push(t), () => undefined) } as unknown as Interact;
    createRuntime({ world, scene: new Group(), kit: createKit(), reduced: false, character, moves: new Moves(character), interact, look: new Look(), planets: PLANETS, lit: new Set(), glints: new Set(), grab: () => undefined, reaches: (b) => grabber.reaches(b, eye), onLit: () => undefined, onGlint: () => undefined, onFly: () => undefined, onPetal: () => undefined, onNote: () => undefined, pieces: new Set(), sees: () => true, onPiece: () => undefined, onDie: () => undefined });
    const tiny = world.bodies.find((b) => b.name === "tiny-planet")!;
    const jug = world.bodies.find((b) => b.name === "jug")!;
    for (const [body, target] of [
      [tiny, targets.find((t) => t.id === `tick:Tiny planet-${tiny.id}`)!],
      [jug, targets.find((t) => t.id === "jug-1")!],
    ] as const) {
      const offered: number[] = [];
      for (let d = 2; d < 3.45; d += 0.1) {
        eye.copy(body.position).addScaledVector(TOWER.axis, d);
        const shown = target.enabled!() && target.within!();
        expect(grabber.grab(body, body.position.clone(), eye), `${body.name} at ${d.toFixed(1)} m`).toBe(shown);
        grabber.release();
        if (shown) offered.push(d);
      }
      expect(offered.length).toBeGreaterThan(3);
      expect(Math.max(...offered)).toBeLessThan(2.5 + body.radius + 0.01);
    }
  });
});

type Hop = { to: number; run: boolean; delay: number; hold: number; stop: number };

function climb(s: S, route: Hop[]) {
  s.runtime.resetPlanet("tick");
  stand(s, "tick", TOWER.button, 0.5);
  run(s, 0.2, { jump: true });
  tick(s, { crouch: true });
  for (let i = 0; i < 120 && !flag(s, "tickStairs"); i++) tick(s);
  if (!flag(s, "tickStairs")) return null;
  const opened = s.runtime.t;
  for (const p of route) {
    const f = TOWER.stairs[p.to];
    let away = false;
    let landed = false;
    for (let i = 0, t = 0; i < 4 * 60 && !landed; i++, t += 1 / 60) {
      if (!s.character.grounded) away = true;
      if (away && s.character.grounded && s.character.ground?.body?.name === `tick-stair-${p.to}`) landed = true;
      else if (s.runtime.dying || (away && s.character.grounded && t > p.delay + 0.3)) return null;
      else {
        face(s, f.at);
        const flat = f.at.clone().sub(s.character.feet).projectOnPlane(s.character.up).length();
        tick(s, { z: p.stop && t >= p.delay && flat < p.stop ? 0 : 1, run: p.run, jump: t >= p.delay && t < p.delay + p.hold });
      }
    }
    if (!landed) return null;
  }
  return s.runtime.t - opened;
}

function offset0(p: Vector3, out: number) {
  return p.clone().addScaledVector(TOWER.axis, -CLOCK.gallery).addScaledVector(TOWER.frame.ex, out).sub(TICK.center).setLength(TICK.radius).add(TICK.center);
}

const inv = TOWER.wallPlate.q.clone().invert();
function onPlate(p: Vector3) {
  const l = p.clone().sub(TOWER.wallPlate.at).applyQuaternion(inv);
  return Math.abs(l.x) < CLOCK.plate && Math.abs(l.z) < CLOCK.plate && l.y > -0.05 && l.y < 0.9;
}

function holder(s: S) {
  const grabber = new Grabber(s.world, s.character.body);
  const view = new Quaternion();
  const hand = { grabber, pitch: -0.5, at: new Vector3(), dir: new Vector3() };
  const sight = () => {
    const c = s.character;
    c.view(hand.pitch, view);
    hand.dir.set(0, 0, -1).applyQuaternion(view);
    const eye = c.eye(1);
    const cam = eye.clone().addScaledVector(c.up, -0.25).addScaledVector(new Vector3(0, 0, 1).applyQuaternion(view), 5.4 * (1 - 0.4 * Math.max(0, hand.pitch)));
    hand.at.copy(cam).addScaledVector(hand.dir, Math.max(0, eye.clone().sub(cam).dot(hand.dir)));
  };
  s.world.onStep(() => {
    if (!grabber.held) return;
    sight();
    grabber.aim(hand.at, hand.dir);
  });
  const take = (b: Body) => {
    sight();
    b.teleport(hand.at.clone().addScaledVector(hand.dir, 0.9));
    expect(grabber.grab(b, b.position.clone(), hand.at)).toBe(true);
    run(s, 40 / 60);
  };
  return Object.assign(hand, { sight, take });
}

type Hand = ReturnType<typeof holder>;

function throwFrom(s: S, hand: Hand, spot: Spot, degrees: number) {
  const tiny = s.world.bodies.filter((b) => b.name === "tiny-planet")[0];
  stand(s, "tick", spot, 0.4);
  face(s, TOWER.wallPlate.at);
  hand.pitch = (degrees * Math.PI) / 180;
  hand.take(tiny);
  hand.sight();
  hand.grabber.throw(hand.dir, s.character.up);
  return tiny;
}
