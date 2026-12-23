// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { Group, MeshBasicMaterial, Vector3 } from "three";
import { World, zone } from "../../src/engine/physics3d";
import { createLightRide } from "../../src/engine/lightRide";
import { LIGHT, RIDE_UP, lightDir } from "../../src/worlds/drive-in/routes";
import { buildBooth, buildCars, buildGate, buildLot, buildNucleus, buildScreen, buildSnackBar } from "../../src/worlds/drive-in/lot";
import { BOARD, CRATE, CRATE_HOMES, HUT, LIFT, TOWER, mountHidden } from "../../src/worlds/drive-in/hidden";
import { sim } from "./hidden-harness";

const lot = (feet: Vector3) => {
  const world = new World({ gravity: [zone.plane(new Vector3(0, -6, 0))] });
  const g = new Group();
  buildLot(world);
  buildNucleus(world);
  buildCars(world, g);
  buildSnackBar(world, g);
  buildBooth(world, g);
  buildGate(world, g);
  buildScreen(world, g, new MeshBasicMaterial());
  const s = sim({ world, gravity: [], feet, mount: mountHidden });
  s.run(1.5);
  return s;
};

beforeEach(() => localStorage.clear());

describe("the marquee", () => {
  const plate = new Vector3(LIFT.x - 0.35, 0, LIFT.z);
  const bucket = new Vector3(LIFT.bucket.x, LIFT.bucket.floor, LIFT.z);
  const platform = (s: ReturnType<typeof lot>) => s.body("hidden-lift-platform").position.y;

  const reachFrom = new Vector3(LIFT.x + 0.4, 0, LIFT.z);
  const load = (s: ReturnType<typeof lot>, jugs: number[]) => {
    for (const i of jugs) {
      const name = `hidden-lift-jug-${i}`;
      s.walkTo(reachFrom, { seconds: 4, within: 0.1 });
      s.lookAt(s.body(name).position);
      expect(s.grab(name)).toBe(true);
      s.run(0.6);
      s.walkTo(plate, { seconds: 4, within: 0.15 });
      s.face(bucket.clone().add(new Vector3(0, 0, 0.45 + (i % 2 ? 0.3 : -0.3))));
      s.character.pitch = 0.1;
      s.run(0.6);
      s.grabber.place();
      s.run(1.2);
    }
  };
  const board = new Vector3(BOARD.x1 - 1, BOARD.top, LIFT.z);

  it("rides up on the plate once four jugs in the bucket outweigh you", () => {
    const s = lot(new Vector3(LIFT.x + 1.5, 0, LIFT.z - 2));
    s.walkTo(reachFrom, { seconds: 4 });
    load(s, [0, 1, 2, 3]);
    s.until(8, () => platform(s) > BOARD.top - 0.2);
    expect(platform(s)).toBeGreaterThan(BOARD.top - 0.2);
    expect(s.feet().y).toBeGreaterThan(BOARD.top - 0.2);
    s.walkTo(board, { seconds: 4 });
    s.run(0.5);
    expect(s.reached("drivein-marquee")).toBe(true);
  });

  it("stays down with three jugs in and goes up alone if you step off", () => {
    const s = lot(new Vector3(LIFT.x + 1.5, 0, LIFT.z - 2));
    s.walkTo(reachFrom, { seconds: 4 });
    load(s, [0, 1, 2]);
    s.run(3);
    expect(platform(s)).toBeLessThan(0.3);
    s.walkTo(new Vector3(LIFT.x + 2.2, 0, LIFT.z - 2), { seconds: 4 });
    s.run(5);
    expect(platform(s)).toBeGreaterThan(BOARD.top - 0.3);
    expect(s.feet().y).toBeLessThan(0.5);
    for (let i = 0; i < 2; i++) s.hop(board, { seconds: 3, run: true });
    expect(s.reached("drivein-marquee")).toBe(false);
    s.run(8);
    expect(platform(s)).toBeLessThan(0.3);
  });

  it("cannot be jumped or climbed from the lot", () => {
    for (const from of [new Vector3(BOARD.x0 + 1, 0, BOARD.z0 - 1.5), new Vector3(BOARD.x1 + 1.5, 0, BOARD.z1)]) {
      const s = lot(from);
      for (let i = 0; i < 3; i++) s.hop(new Vector3((BOARD.x0 + BOARD.x1) / 2, BOARD.top, (BOARD.z0 + BOARD.z1) / 2), { seconds: 3, run: true });
      expect(s.feet().y).toBeLessThan(BOARD.top - 1);
      expect(s.reached("drivein-marquee")).toBe(false);
    }
  });
});

describe("the light from the lighthouse", () => {
  it("carries you down to its pool without touching anything, from anywhere across the beam", () => {
    const dir = lightDir();
    const side = new Vector3(0, 1, 0).cross(dir).normalize();
    for (const off of [-0.6, -0.3, 0, 0.3, 0.6]) {
      const s = lot(new Vector3(0, 0, 0));
      const from = LIGHT.pool.clone().add(new Vector3(0, RIDE_UP, 0));
      const ride = createLightRide(s.character);
      s.character.teleport(from.clone().addScaledVector(dir, 30).addScaledVector(side, off).add(new Vector3(0, -s.character.ride, 0)), new Vector3(0, 1, 0));
      ride.start({ from, dir, radius: LIGHT.r, hold: [0, 60] }, -12, true);
      const stop = s.world.onStep((h) => void (ride.shaft && ride.step(h) === "low" && ride.stop()));
      s.until(15, () => !ride.shaft);
      stop();
      const at = s.character.body.position.clone().sub(from);
      expect(ride.shaft).toBe(null);
      expect(Math.hypot(at.x, at.z), `${off} m off the middle, lands at the pool`).toBeLessThan(0.8);
      expect(Math.abs(at.dot(side) - off), `${off} m off the middle, nothing pushed you sideways`).toBeLessThan(0.05);
    }
  });
});

describe("the ticket hut", () => {
  const hole = new Vector3(HUT.x1 + 0.9, 0, (HUT.hole.z0 + HUT.hole.z1) / 2);
  const inside = new Vector3(HUT.x1 - 1.2, 0, (HUT.hole.z0 + HUT.hole.z1) / 2);

  it("lets you in through the vent on hands and knees", () => {
    const s = lot(hole.clone());
    expect(s.walkTo(inside, { seconds: 5, crouch: true })).toBe(true);
    s.run(0.3, { crouch: true });
    expect(s.reached("drivein-hut")).toBe(true);
  });

  it("keeps out anyone walking or jumping at the vent, door or window", () => {
    for (const [from, run] of [
      [hole, false],
      [hole, true],
      [new Vector3(16, 0, HUT.z0 - 2), true],
      [new Vector3(17.25, 0, HUT.z0 - 2), true],
    ] as const) {
      const s = lot(from.clone());
      s.walkTo(inside, { seconds: 4, run });
      s.hop(inside, { seconds: 2, run });
      s.walkTo(inside, { seconds: 2, run });
      expect(s.reached("drivein-hut")).toBe(false);
    }
  });
});

describe("the searchlight tower", () => {
  const foot = new Vector3(TOWER.x - TOWER.deck / 2 - CRATE / 2 - 0.15, 0, TOWER.z);
  const step = foot.clone().add(new Vector3(0, 0, -CRATE - 0.1));
  const deck = new Vector3(TOWER.x, TOWER.top, TOWER.z);

  const carry = (s: ReturnType<typeof lot>, i: number, to: Vector3) => {
    const name = `hidden-crate-${i}`;
    const b = s.body(name);
    s.walkTo(s.feet().clone().add(new Vector3(-2.5, 0, 0)), { seconds: 4, within: 0.3 });
    s.walkTo(b.position.clone().setY(0).add(new Vector3(-1.9, 0, 0)), { seconds: 8, within: 0.2 });
    s.lookAt(b.position);
    expect(s.grab(name)).toBe(true);
    const stacking = to.y > CRATE;
    const pitch = stacking ? 0.5 : -0.2;
    s.character.pitch = stacking ? 1.1 : pitch;
    s.run(0.5);
    const reach = 1.55 * Math.cos(pitch) + 0.53 * Math.sin(pitch);
    s.walkTo(to.clone().setY(0).add(new Vector3(-reach - 1, 0, 0)), { seconds: 10, within: 0.3 });
    s.walkTo(to.clone().setY(0).add(new Vector3(-reach, 0, 0)), { seconds: 10, within: 0.1 });
    s.face(to.clone().add(new Vector3(0, 0, -0.68)));
    s.character.pitch = pitch;
    s.run(0.8);
    s.grabber.place();
    s.run(2);
    return b;
  };

  it("is a jump from a stack of crates", () => {
    const s = lot(new Vector3(TOWER.x - 3, 0, TOWER.z + 3));
    const low = carry(s, 1, step.clone().setY(CRATE / 2));
    const a = carry(s, 0, foot.clone().setY(CRATE / 2));
    expect(Math.abs(a.position.x - foot.x)).toBeLessThan(0.45);
    const b = carry(s, 2, a.position.clone().setY(CRATE * 1.5));
    expect(b.position.y).toBeGreaterThan(CRATE * 1.4);
    for (const p of [new Vector3(foot.x - 2.2, 0, step.z - 1.4), new Vector3(foot.x, 0, step.z - 1.4)]) s.walkTo(p, { seconds: 6, within: 0.2 });
    s.hop(low.position.clone(), { seconds: 3, delay: 0.3 });
    expect(s.feet().y).toBeGreaterThan(CRATE - 0.1);
    s.hop(b.position.clone(), { seconds: 3, delay: 0.3 });
    expect(s.feet().y).toBeGreaterThan(2 * CRATE - 0.1);
    s.hop(deck, { seconds: 3, delay: 0.6 });
    s.run(0.5);
    expect(s.feet().y).toBeGreaterThan(TOWER.top - 0.1);
    expect(s.reached("drivein-tower")).toBe(true);
  });

  it("is out of reach from the ground or one crate", () => {
    const s = lot(new Vector3(TOWER.x - 3, 0, TOWER.z));
    for (let i = 0; i < 3; i++) s.hop(deck, { seconds: 3, run: true });
    expect(s.reached("drivein-tower")).toBe(false);
    const t = lot(new Vector3(TOWER.x - 3, 0, TOWER.z + 3));
    carry(t, 0, foot.clone().setY(CRATE / 2));
    t.walkTo(foot.clone().add(new Vector3(-1.6, 0, 0)), { seconds: 6, within: 0.2 });
    t.hop(foot, { seconds: 3 });
    expect(t.feet().y).toBeGreaterThan(CRATE - 0.1);
    for (const delay of [0, 0.6]) {
      t.walkTo(foot, { seconds: 2 });
      t.hop(deck, { seconds: 3, run: !delay, delay });
    }
    expect(t.reached("drivein-tower")).toBe(false);
  });

  it("starts with the crates spread out on the ground", () => {
    const s = lot(new Vector3(0, 0, 0));
    CRATE_HOMES.forEach((h, i) => expect(s.body(`hidden-crate-${i}`).position.distanceTo(h)).toBeLessThan(0.2));
  });
});
