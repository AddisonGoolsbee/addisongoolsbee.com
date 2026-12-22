// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Mesh, Quaternion, Scene, Vector3 } from "three";
import { createJug } from "../../src/engine/props/jug";
import { CharacterController, Grabber, World, box, sphere, zone } from "../../src/engine/physics3d";
import { looseTarget } from "../../src/worlds/moon/loose";

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

function held(pose?: { upright: boolean; centre: boolean }) {
  const world = new World({ gravity: [zone.plane(v(0, -9, 0))] });
  world.add({ shape: box(60, 1, 60), kind: "static", position: v(0, -0.5, 0) });
  const character = new CharacterController(world, { position: v(0, 0, 0) });
  const grabber = new Grabber(world, character.body);
  const jug = createJug(world, new Scene(), { position: v(0.4, 0.3, -1.2), quaternion: new Quaternion().setFromAxisAngle(v(1, 0.3, 0).normalize(), 1.1), fill: 0.6 });
  for (let i = 0; i < 60; i++) world.fixedStep();
  const eye = character.eye(1);
  expect(grabber.grab(jug.body, jug.body.position.clone(), eye, pose)).toBe(true);
  const ahead = v(0, -0.25, -1).normalize();
  for (let i = 0; i < 180; i++) {
    grabber.aim(character.eye(1), ahead);
    world.fixedStep();
  }
  const e = character.eye(1);
  const rel = jug.body.position.clone().sub(e);
  return { tilt: (v(0, 1, 0).applyQuaternion(jug.body.quaternion).angleTo(v(0, 1, 0)) * 180) / Math.PI, side: rel.x };
}

describe("holding a moon jug", () => {
  it("holds it upright and in the middle of the view", () => {
    const { tilt, side } = held({ upright: true, centre: true });
    expect(tilt).toBeLessThan(4);
    expect(Math.abs(side)).toBeLessThan(0.04);
  });

  it("the default hold keeps the old pose, off to the right and tipped as it was", () => {
    const { tilt, side } = held();
    expect(tilt).toBeGreaterThan(20);
    expect(side).toBeGreaterThan(0.2);
  });
});

describe("moon rocks and jugs in hand's reach", () => {
  it("shows a rock or a jug only where the grabber will take it", () => {
    const world = new World({ gravity: [zone.plane(v(0, -9, 0))] });
    world.add({ shape: box(60, 1, 60), kind: "static", position: v(0, -0.5, 0) });
    const character = new CharacterController(world, { position: v(0, 0, 0) });
    const grabber = new Grabber(world, character.body);
    const rock = world.add({ shape: sphere(0.3), position: v(0, 0.3, -6), mass: 3, name: "rock" });
    const jug = createJug(world, new Scene(), { position: v(3, 0.3, -6), quaternion: new Quaternion(), fill: 0.6 });
    const eye = new Vector3();
    for (const l of [
      { body: rock, object: new Mesh(), kind: "rock" as const, index: 0, tower: -1 },
      { body: jug.body, object: jug.object, kind: "jug" as const, index: 0, tower: 0, jug },
    ]) {
      const target = looseTarget(l, 0, grabber, () => eye, () => undefined);
      const shown: number[] = [];
      for (let d = 1.5; d < 3.95; d += 0.1) {
        eye.copy(l.body.position).add(v(0, 1.2, d));
        const offered = target.enabled!() && target.within!();
        expect(grabber.grab(l.body, l.body.position.clone(), eye), `${l.kind} at ${eye.distanceTo(l.body.position).toFixed(2)} m`).toBe(offered);
        grabber.release();
        if (offered) shown.push(eye.distanceTo(l.body.position));
      }
      expect(shown.length).toBeGreaterThan(3);
      expect(Math.max(...shown)).toBeLessThan(2.5 + l.body.radius + 0.01);
    }
  });
});
