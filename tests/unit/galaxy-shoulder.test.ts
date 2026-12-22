// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { PerspectiveCamera, Vector3 } from "three";
import { Look } from "../../src/engine/look";
import { Grabber, type Body } from "../../src/engine/physics3d";
import { GHOST, createAvatar } from "../../src/worlds/galaxy/avatar";
import { createKit } from "../../src/worlds/galaxy/kit/art";
import { RIG, createRig } from "../../src/worlds/galaxy/rig";
import { createThrowAim } from "../../src/worlds/galaxy/throw";
import type { Spot } from "../../src/worlds/galaxy/kit/types";
import { RADII, pebbleCenters } from "../../src/worlds/galaxy/planets/pebbles";
import { TOWER } from "../../src/worlds/galaxy/planets/tick";
import { CLOCK } from "../../src/worlds/galaxy/planets/tick";
import { flag, run, setup, stand, type S } from "./galaxy-c-kit";
import { cupTarget, tinyOf } from "./galaxy-throw-kit";

const top = (c: Vector3, r: number, d: Vector3): Spot => ({ at: c.clone().addScaledVector(d, r), up: d.clone() });

function sweep(s: S, planet: string, spot: Spot) {
  stand(s, planet, spot, 0.6);
  const camera = new PerspectiveCamera(62, 1.6, 0.05, 50);
  const look = new Look();
  look.pitchRange = [-1.2, 1.0];
  const rig = createRig(camera, s.character, s.world, look);
  const mine = (b: Body) => b !== s.character.body && b !== s.character.legs;
  const inside = (p: Vector3) => s.world.clearance(p, 0.05, mine, new Vector3()).distanceTo(p) > 1e-4;
  const bad: string[] = [];
  let shifted = 0;
  for (let yaw = 0; yaw < 360; yaw += 20)
    for (const pitch of [-1.2, -0.6, 0, 0.5, 1.0]) {
      look.set((yaw * Math.PI) / 180, pitch);
      rig.update(1 / 60, { alpha: 1, fov: 62, flying: false, sprinting: false, reduced: false, snap: true });
      const plain = inside(camera.position);
      for (let i = 0; i < 30; i++) rig.update(1 / 60, { alpha: 1, fov: 62, flying: false, sprinting: false, reduced: false, shoulder: true });
      shifted = Math.max(shifted, rig.offset.length());
      if (!plain && inside(camera.position)) bad.push(`${planet} yaw ${yaw} pitch ${pitch}`);
    }
  return { bad, shifted };
}

describe("over the shoulder camera while holding", () => {
  it("never puts the camera inside a pebble", () => {
    const s = setup();
    const cs = pebbleCenters();
    for (const [i, d] of [
      [1, new Vector3(0, 1, 0)],
      [2, new Vector3(0.3, 1, 0.2).normalize()],
      [4, new Vector3(-0.4, 1, 0).normalize()],
    ] as [number, Vector3][]) {
      const { bad, shifted } = sweep(s, "pebbles", top(cs[i], RADII[i], d));
      expect(bad).toEqual([]);
      expect(shifted).toBeGreaterThan(0.5);
    }
  });

  it("never puts the camera inside Tick's tower, gallery or ground, standing against the tower", () => {
    const s = setup();
    for (const az of [0, 1.2, 2.4, -1.6]) {
      const { bad } = sweep(s, "tick", TOWER.frame.spot(0.24, az));
      expect(bad).toEqual([]);
    }
  });

  it("eases over in about a quarter second and snaps under reduced motion", () => {
    const s = setup();
    stand(s, "tick", TOWER.frame.spot(0.87, 0), 0.6);
    const camera = new PerspectiveCamera(62, 1.6, 0.05, 50);
    const rig = createRig(camera, s.character, s.world, new Look());
    const o = { alpha: 1, fov: 62, flying: false, sprinting: false, reduced: false, snap: true };
    rig.update(1 / 60, o);
    const full = Math.hypot(RIG.side, RIG.rise);
    rig.update(0.1, { ...o, snap: false, shoulder: true });
    expect(rig.offset.length()).toBeLessThan(full * 0.6);
    rig.update(0.16, { ...o, snap: false, shoulder: true });
    expect(rig.offset.length()).toBeCloseTo(full, 3);
    rig.update(0.3, { ...o, snap: false });
    expect(rig.offset.length()).toBe(0);
    rig.update(1 / 60, { ...o, snap: false, reduced: true, shoulder: true });
    expect(rig.offset.length()).toBeCloseTo(full, 3);
  });

  it("pulls in short of the tower and the gallery on the wall under the gallery, and fades the gnome once it is close", () => {
    const s = setup();
    const tiny = tinyOf(s);
    tiny.teleport(TOWER.wallPlate.at.clone().addScaledVector(TOWER.wallPlate.up, 0.4));
    run(s, 1);
    expect(flag(s, "tickWall")).toBe(true);
    const out = new Vector3(0, 0, -1).applyQuaternion(TOWER.gallery.q);
    const camera = new PerspectiveCamera(62, 1.6, 0.05, 50);
    const look = new Look();
    look.pitchRange = [-1.2, 1.0];
    const avatar = createAvatar(createKit(), s.character, s.moves, false);
    const rig = createRig(camera, s.character, s.world, look);
    const mine = (b: Body) => b !== s.character.body && b !== s.character.legs && b.kind !== "dynamic";
    const bad: string[] = [];
    let pulled = 0;
    let faded = 0;
    for (const height of [2.4, 3.3]) {
      stand(s, "tick", { at: TOWER.top.at.clone().addScaledVector(TOWER.axis, height - CLOCK.height).addScaledVector(out, CLOCK.half), up: out.clone() }, 0.6);
      for (let yaw = 0; yaw < 360; yaw += 30)
        for (const pitch of [-1.2, -0.5, 0, 0.5, 1.0])
          for (const shoulder of [false, true]) {
            look.set((yaw * Math.PI) / 180, pitch);
            rig.update(1 / 60, { alpha: 1, fov: 62, flying: false, sprinting: false, reduced: false, snap: true, shoulder: !shoulder });
            for (let i = 0; i < 20; i++) rig.update(1 / 60, { alpha: 1, fov: 62, flying: false, sprinting: false, reduced: false, shoulder });
            const eye = s.character.eye(1);
            const line = camera.position.clone().sub(eye);
            const span = line.length();
            const hit = span > 1e-6 ? s.world.raycast(eye, line.divideScalar(span), span + 0.1, mine) : null;
            const squeezed = s.world.clearance(camera.position, RIG.ball - 0.05, mine, new Vector3()).distanceTo(camera.position) > 1e-4;
            if (hit || squeezed) bad.push(`height ${height} yaw ${yaw} pitch ${pitch} shoulder ${shoulder}: ${hit ? `blocked ${hit.distance.toFixed(2)} of ${span.toFixed(2)} m` : "within 0.15 m of a wall"}`);
            if (span < RIG.distance - 0.5) pulled++;
            for (let i = 0; i < 20; i++) {
              avatar.update(1 / 60, 1);
              avatar.fade(1 / 60, camera.position, [], false);
            }
            if (span < GHOST.near) {
              faded++;
              expect(avatar.opacity, `height ${height} yaw ${yaw} pitch ${pitch}`).toBeCloseTo(GHOST.opacity, 5);
            }
          }
    }
    console.log(`wall camera: pulled in ${pulled}, faded ${faded}`);
    expect(bad).toEqual([]);
    expect(pulled).toBeGreaterThan(10);
    expect(faded).toBeGreaterThan(0);
  });

  it("after walking backwards while holding, the gnome faces and throws where the camera aims, never back at it", () => {
    const s = setup();
    stand(s, "tick", TOWER.frame.spot(0.9, 0), 0.5);
    const c = s.character;
    const camera = new PerspectiveCamera(62, 1.6, 0.05, 50);
    const look = new Look();
    const rig = createRig(camera, c, s.world, look);
    const avatar = createAvatar(createKit(), c, s.moves, false);
    const grabber = new Grabber(s.world, c.body);
    const aim = createThrowAim(s.world, c, grabber, cupTarget);
    const head = new Vector3();
    const cross = new Vector3();
    const eye = new Vector3();
    const forward = () => new Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    look.set(0, 0.2);
    const frame = (z: number, x = 0) => {
      c.yaw = look.yaw;
      c.pitch = look.pitch;
      c.input = { x, z, run: false, jump: false, crouch: false };
      s.moves.input(c.input);
      if (grabber.held) grabber.aim(head, forward());
      s.world.fixedStep();
      rig.update(1 / 60, { alpha: 1, fov: 62, flying: false, sprinting: false, reduced: false, shoulder: !!grabber.held });
      rig.sight(camera.position, forward(), c.eye(1, eye), cross, head);
      aim.plan(!!grabber.held, camera.position, forward(), cross, head, c.up);
      avatar.update(1 / 60, 1, grabber.held ? forward() : null);
    };
    for (let i = 0; i < 10; i++) frame(0);
    const tiny = tinyOf(s);
    tiny.teleport(head.clone().addScaledVector(forward(), 1));
    expect(grabber.grab(tiny, tiny.position.clone(), head)).toBe(true);
    for (let i = 0; i < 40; i++) frame(0);
    for (let i = 0; i < 90; i++) frame(-1, 0.2);
    const flat = (v: Vector3) => v.clone().projectOnPlane(c.up).normalize();
    const ahead = flat(forward());
    expect(c.body.velocity.dot(ahead)).toBeLessThan(-1);
    expect(avatar.facing.dot(ahead)).toBeGreaterThan(0.95);
    expect(flat(aim.velocity).dot(ahead)).toBeGreaterThan(0.95);
    aim.fire();
    expect(flat(tiny.velocity).dot(ahead)).toBeGreaterThan(0.95);
    expect(tiny.velocity.clone().sub(c.body.velocity).dot(ahead)).toBeGreaterThan(5);
  });
});
