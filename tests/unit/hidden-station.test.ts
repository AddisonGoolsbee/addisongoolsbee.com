// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { Box3, Quaternion, Vector3 } from "three";
import { aimPlane, box, sphere, zone, World, type Body } from "../../src/engine/physics3d";
import { buildRooms } from "../../src/worlds/station/rooms";
import { CUBE, CUBE_CENTER, type V3 } from "../../src/worlds/station/layout";
import { DOWN, faceOnPlate, type Face } from "../../src/worlds/station/gravity";
import { DEAD, LEDGE, SHELF, SHELF_AT, mountHidden } from "../../src/worlds/station/hidden";
import { sim, type Sim } from "./hidden-harness";

const G = 9.8;
const region = (min: V3, max: V3) => new Box3(new Vector3(...min), new Vector3(...max));

function station(feet: Vector3) {
  const cubeG = new Vector3(0, -G, 0);
  const cube = zone.plane(cubeG, region(CUBE.min, CUBE.max));
  const world = new World({ gravity: [zone.plane(new Vector3(0, -G, 0), region([-6.5, -1, -38], [6.5, 5.2, 8.5]), { priority: 2 }), cube] });
  for (const c of buildRooms().colliders)
    world.add({ shape: box(c.half[0] * 2, c.half[1] * 2, c.half[2] * 2), kind: "static", position: new Vector3(...c.center), quaternion: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), c.yaw), friction: 0.7, restitution: 0.15 });
  const weights: Body[] = [];
  const state = { floor: "-y" as Face, cooldown: 0 };
  const tmp = new Vector3();
  let s: Sim | null = null;
  s = sim({
    world,
    gravity: [],
    feet,
    character: { height: 1.75, eye: 1.62, crouch: 0.98, speed: 3.6, sprint: 1.65 },
    mount: mountHidden,
    before: (w, h) => {
      const c = s?.character;
      if (!c) return;
      const zero = w.gravityAt(c.body.position, tmp).length() < 0.6;
      if ((c.mode === "fly") !== zero) c.fly(zero);
      state.cooldown -= h;
      for (const b of weights) {
        if (b.held || b.velocity.length() < 1.6 || state.cooldown > 0) continue;
        const face = faceOnPlate([b.position.x, b.position.y, b.position.z], CUBE_CENTER, 4, 1.0);
        if (face && face !== state.floor) {
          state.floor = face;
          state.cooldown = 1;
          aimPlane(cube, cubeG.set(...DOWN[face]).multiplyScalar(G));
          for (const x of w.bodies) x.wake();
        }
      }
    },
  });
  const weight = (at: Vector3) => {
    const b = world.add({ shape: sphere(0.2), position: at, mass: 1.6, restitution: 0.25, friction: 0.6, name: `weight-${weights.length}` });
    weights.push(b);
    return b;
  };
  return Object.assign(s, { state, weight });
}

type Station = ReturnType<typeof station>;

function throwOnto(s: Station, b: Body, plate: Vector3) {
  const ledge = new Box3(new Vector3(LEDGE.x0, LEDGE.top - LEDGE.thick, LEDGE.z0), new Vector3(LEDGE.x1, LEDGE.top, LEDGE.z1)).expandByScalar(0.3);
  const cube = new Box3(new Vector3(...CUBE.min), new Vector3(...CUBE.max)).expandByScalar(-0.15);
  const speed = (13 * 8) / (8 + 1.6);
  const g = new Vector3();
  let best: Vector3 | null = null;
  let miss = Infinity;
  for (let yaw = -0.6; yaw <= 0.6; yaw += 0.05)
    for (let a = -1.4; a <= 1.4; a += 0.02) {
      const up = s.character.up;
      const flat = plate.clone().sub(b.position).projectOnPlane(up).normalize().applyAxisAngle(up, yaw);
      const dir = flat.multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a)).normalize();
      const p = b.position.clone();
      const v = dir.clone().multiplyScalar(speed);
      for (let i = 0; i < 300; i++) {
        v.addScaledVector(s.world.gravityAt(p, g), 1 / 120);
        p.addScaledVector(v, 1 / 120);
        if (ledge.containsPoint(p) || !cube.containsPoint(p)) break;
        const d = p.distanceTo(plate);
        if (d < miss) {
          miss = d;
          best = dir;
        }
      }
    }
  s.lookAt(s.character.eye(1).add(best!));
  s.run(0.05);
  return s.grabber.throw(new Vector3(0, 0, -1).applyQuaternion(s.character.view(s.character.pitch)), s.character.up);
}

const grabWeight = (s: Station, b: Body) => {
  s.walkTo(b.position.clone(), { seconds: 6, within: 0.9 });
  s.lookAt(b.position);
  s.grab(b.name!);
  s.run(0.3);
  expect(s.grabber.held).toBe(b);
};

beforeEach(() => localStorage.clear());

describe("the shelf over the dead patch in the hub", () => {
  it("floats you up off the scorched grate and lets you drift onto the shelf", () => {
    const s = station(DEAD.at.clone().addScaledVector(SHELF_AT.clone().sub(DEAD.at).setY(0).normalize(), -1.2).setY(0));
    s.run(0.5);
    expect(s.character.grounded).toBe(true);
    expect(s.walkTo(DEAD.at, { seconds: 4, within: 0.3 })).toBe(true);
    s.until(1, () => s.character.mode === "fly");
    expect(s.character.mode).toBe("fly");
    expect(s.until(4, () => s.feet().y > SHELF.top - 0.1, () => ({ jump: true }))).toBe(true);
    s.until(4, () => s.character.mode === "walk", () => {
      s.face(SHELF_AT);
      return { z: 1, jump: true };
    });
    s.walkTo(SHELF_AT, { seconds: 2, within: 0.3 });
    s.run(0.5);
    expect(s.feet().y).toBeGreaterThan(SHELF.top - 0.1);
    expect(s.reached("station-shelf")).toBe(true);
  });

  it("is out of reach from the floor, walking or running", () => {
    for (const run of [false, true]) {
      const s = station(SHELF_AT.clone().sub(new Vector3(0, 0, -20)).setY(0).multiplyScalar(0.62).add(new Vector3(0, 0, -20)));
      s.run(0.5);
      s.hop(SHELF_AT, { seconds: 3, run });
      s.run(0.5);
      expect(s.reached("station-shelf")).toBe(false);
      expect(s.feet().y).toBeLessThan(0.5);
    }
  });

  it("is still out of reach standing on the cube's chair", () => {
    const s = station(SHELF_AT.clone().sub(new Vector3(0, 0, -20)).setY(0).multiplyScalar(0.55).add(new Vector3(0, 0, -20)));
    const chairAt = SHELF_AT.clone().sub(new Vector3(0, 0, -20)).setY(0).multiplyScalar(0.79).add(new Vector3(0, 0.45, -20));
    s.world.add({ shape: box(0.5, 0.9, 0.5), position: chairAt, mass: 8, friction: 0.7, name: "chair" });
    s.run(0.5);
    s.hop(chairAt.clone().setY(0.9), { seconds: 3, within: 0.05 });
    expect(s.feet().y).toBeGreaterThan(0.8);
    s.hop(SHELF_AT, { seconds: 3 });
    s.run(0.5);
    expect(s.reached("station-shelf")).toBe(false);
  });
});

describe("the ledge high in the orientation cube", () => {
  const minusX = new Vector3(CUBE.min[0], 4, -20);
  const minusY = new Vector3(CUBE_CENTER[0], 0.15, -20);

  const toWall = (s: Station) => {
    const b = s.weight(new Vector3(CUBE_CENTER[0] - 0.8, 0.3, -20));
    s.run(0.5);
    grabWeight(s, b);
    throwOnto(s, b, minusX);
    expect(s.until(3, () => s.state.floor === "-x")).toBe(true);
    s.run(2.5);
    expect(s.character.grounded).toBe(true);
    expect(s.feet().x).toBeLessThan(CUBE.min[0] + 0.1);
    return b;
  };

  it("drops you onto it when down flips back while you stand on the wall above", () => {
    const s = station(new Vector3(CUBE_CENTER[0], 0, -20));
    const b = toWall(s);
    grabWeight(s, b);
    const x = CUBE.min[0];
    for (const p of [new Vector3(x, 4.6, -22.3), new Vector3(x, 6.7, -22.3), new Vector3(x, 6.7, -20)]) expect(s.walkTo(p, { seconds: 6, within: 0.25 })).toBe(true);
    expect(s.grabber.held).toBe(b);
    throwOnto(s, b, minusY);
    expect(s.until(3, () => s.state.floor === "-y")).toBe(true);
    s.run(2.5);
    expect(s.character.grounded).toBe(true);
    expect(s.feet().y).toBeGreaterThan(LEDGE.top - 0.1);
    expect(s.reached("station-ledge")).toBe(true);
  });

  it("does not count standing on the wall above it", () => {
    const s = station(new Vector3(CUBE_CENTER[0], 0, -20));
    toWall(s);
    const x = CUBE.min[0];
    for (const p of [new Vector3(x, 4.6, -22.3), new Vector3(x, 6.7, -22.3), new Vector3(x, 6.7, -20)]) s.walkTo(p, { seconds: 6, within: 0.25 });
    s.run(1);
    expect(s.reached("station-ledge")).toBe(false);
  });

  it("is out of reach from the floor", () => {
    for (const run of [false, true]) {
      const s = station(new Vector3(CUBE.min[0] + 3, 0, -20));
      s.run(0.5);
      s.hop(new Vector3(LEDGE.x0 + 0.7, LEDGE.top, -20), { seconds: 3, run });
      s.run(0.5);
      expect(s.reached("station-ledge")).toBe(false);
      expect(s.feet().y).toBeLessThan(0.5);
    }
  });
});
