import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { CharacterController, World, dominantField, flight, solveLaunch } from "../../src/engine/physics3d";
import { CENTERS, CUBE, FINDS, HOLE_AXIS, HOOP, JUGS, LANDINGS, LOCKET, ORDER, RING_TOP, ROUTES, SLING_AT, SPRIG, SPRIG_GAP, TREE, skyFields, type PlanetName } from "../../src/worlds/moon/sky/layout";
import { PLAYER } from "../../src/worlds/moon/physics";
import { addColliders } from "../../src/worlds/moon/sky/shapes";

function setup() {
  const fields = skyFields();
  const world = new World({ gravity: fields.list });
  addColliders(world);
  const owner = (p: Vector3) => {
    const i = dominantField(world.fields, p);
    return i < 0 ? "space" : fields.owner[i];
  };
  return { world, fields, owner };
}

const across = (up: Vector3) => new Vector3(1, 0, 0).cross(up).lengthSq() > 0.1 ? new Vector3(1, 0, 0).projectOnPlane(up).normalize() : new Vector3(0, 0, 1).projectOnPlane(up).normalize();

const frames = (world: World, seconds: number, each?: () => void) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    each?.();
    world.step(1 / 60);
  }
};

describe("moon sky layout", () => {
  it("gives every landing, pad and find to its own planet's gravity", () => {
    const { owner } = setup();
    for (const name of ORDER) expect(owner(LANDINGS[name].at.clone().addScaledVector(LANDINGS[name].up, 0.9))).toBe(name);
    for (const r of ROUTES) expect(owner(r.pad.at.clone().addScaledVector(r.pad.up, 0.9))).toBe(r.from);
    for (const f of FINDS) expect(owner(f.spot.at.clone().addScaledVector(f.spot.up, 0.9))).toBe(f.spot.planet);
    expect(owner(SLING_AT.clone().addScaledVector(LANDINGS.moon.up, 1))).toBe("moon");
  });

  it("keeps every find away from the pads and landings on its planet", () => {
    for (const f of FINDS) {
      for (const r of ROUTES) if (r.pad.planet === f.spot.planet) expect(f.spot.at.distanceTo(r.pad.at), `${f.item} by ${r.id}`).toBeGreaterThan(2.5);
      expect(f.spot.at.distanceTo(LANDINGS[f.spot.planet].at), f.item).toBeGreaterThan(2.5);
    }
    for (const spot of [LANDINGS.sprig, SPRIG_GAP, ...ROUTES.filter((r) => r.from === "sprig").map((r) => r.pad)]) expect(TREE.at.distanceTo(spot.at)).toBeGreaterThan(2.5);
  });

  it("stands each jug clear of where you land, launch, find things and the tree", () => {
    for (const j of JUGS) {
      const spots = [...Object.values(LANDINGS), ...ROUTES.map((r) => r.pad), ...FINDS.map((f) => f.spot), TREE, SPRIG_GAP].filter((s) => s.planet === j.spot.planet);
      for (const s of spots) expect(j.spot.at.distanceTo(s.at)).toBeGreaterThan(1.2);
    }
  });

  it("keeps every flight clear of the planets it is not leaving or reaching", () => {
    const { world } = setup();
    const radius: Record<PlanetName, number> = { sprig: 2.6, locket: 5, hoop: HOOP.outside, cube: CUBE.half * 1.8, inkwell: 4.5 };
    for (const r of ROUTES) {
      const to = LANDINGS[r.to];
      const from = r.pad.at.clone().addScaledVector(r.pad.up, 1);
      const v = solveLaunch(world.fields, from, to.at.clone().addScaledVector(to.up, 1), r.time, 1 / 120);
      expect(v.dot(r.pad.up), r.id).toBeGreaterThan(0);
      for (let t = 0.1; t < r.time - 0.15; t += 0.1) {
        const p = flight(world.fields, from, v, t, 1 / 120);
        for (const name of ORDER) {
          if (name === r.from || name === r.to) continue;
          expect(p.distanceTo(CENTERS[name]), `${r.id} at ${t.toFixed(1)} s passes ${name}`).toBeGreaterThan(radius[name] + 1);
        }
      }
    }
  });

  it("lands every pad's flight on the planet it points at", () => {
    for (const r of ROUTES) {
      const { world, owner } = setup();
      const c = new CharacterController(world, { position: r.pad.at, up: r.pad.up, forward: across(r.pad.up), ...PLAYER });
      frames(world, 0.3);
      const to = LANDINGS[r.to];
      c.launch(solveLaunch(world.fields, c.body.position, to.at.clone().addScaledVector(to.up, c.ride), r.time, world.fixed / world.substeps), r.time);
      let closest = Infinity;
      frames(world, r.time + 1.2, () => (closest = Math.min(closest, c.feet.distanceTo(to.at))));
      if (r.to === "moon") {
        expect(closest, r.id).toBeLessThan(7);
        continue;
      }
      expect(c.grounded, r.id).toBe(true);
      expect(owner(c.body.position), r.id).toBe(r.to);
      expect(c.feet.distanceTo(to.at), r.id).toBeLessThan(2);
    }
  });

  it("walks all the way round each round planet under its own gravity", () => {
    for (const name of ["sprig", "inkwell"] as PlanetName[]) {
      const { world, owner } = setup();
      const spot = LANDINGS[name];
      const c = new CharacterController(world, { position: spot.at, up: spot.up, forward: across(spot.up), ...PLAYER });
      frames(world, 0.5);
      const start = c.up.clone();
      let turned = 0;
      let last = c.up.clone();
      let grounded = 0;
      c.input = { x: 0, z: 1, run: false, jump: false };
      frames(world, 9, () => {
        turned += last.angleTo(c.up);
        last = c.up.clone();
        if (c.grounded) grounded++;
      });
      expect(owner(c.body.position), name).toBe(name);
      expect(turned, name).toBeGreaterThan(Math.PI * 2);
      expect(grounded / (9 * 60), name).toBeGreaterThan(0.9);
      expect(start.length()).toBeCloseTo(1);
    }
  });

  it("walks the ring of the ringed planet and drops off its inner edge onto the planet", () => {
    const { world, owner } = setup();
    const spot = LANDINGS.hoop;
    const c = new CharacterController(world, { position: spot.at, up: spot.up, forward: across(spot.up), ...PLAYER });
    frames(world, 0.5);
    const angle = () => Math.atan2(c.body.position.z - HOOP.center.z, c.body.position.x - HOOP.center.x);
    let swept = 0;
    let prev = angle();
    let grounded = 0;
    c.input = { x: 0, z: 1, run: false, jump: false };
    frames(world, 8, () => {
      const p = c.body.position.clone().sub(HOOP.center).setY(0).normalize();
      const along = new Vector3(-p.z, 0, p.x);
      const fwd = c.heading();
      c.yaw += Math.atan2(fwd.clone().cross(along).dot(c.up), fwd.dot(along));
      const a = angle();
      swept += Math.atan2(Math.sin(a - prev), Math.cos(a - prev));
      prev = a;
      if (c.grounded) grounded++;
    });
    expect(Math.abs(swept)).toBeGreaterThan(Math.PI * 1.2);
    expect(grounded / (8 * 60)).toBeGreaterThan(0.9);
    expect(c.feet.y).toBeGreaterThan(RING_TOP - 0.2);
    const inward = HOOP.center.clone().sub(c.body.position).setY(0).normalize();
    const fwd = c.heading();
    c.yaw += Math.atan2(fwd.clone().cross(inward).dot(c.up), fwd.dot(inward));
    frames(world, 4);
    expect(owner(c.body.position)).toBe("hoop");
    expect(c.grounded).toBe(true);
    expect(c.body.position.distanceTo(HOOP.center)).toBeLessThan(HOOP.radius + 1.6);
  });

  it("turns gravity at every edge of the cube, so walking straight goes all the way round", () => {
    const { world, owner } = setup();
    const spot = LANDINGS.cube;
    const c = new CharacterController(world, { position: spot.at, up: spot.up, forward: across(spot.up), ...PLAYER });
    frames(world, 0.5);
    const ups = new Set<string>();
    c.input = { x: 0, z: 1, run: false, jump: false };
    frames(world, 9, () => {
      const u = c.up;
      const axis = [u.x, u.y, u.z].map((n) => (Math.abs(n) > 0.95 ? Math.sign(n) : 0)).join(",");
      if (c.grounded && axis !== "0,0,0") ups.add(axis);
    });
    expect(owner(c.body.position)).toBe("cube");
    expect(ups.size).toBeGreaterThanOrEqual(4);
  });

  it("drops you through the hollow planet's hole onto the little core inside", () => {
    const { world, owner } = setup();
    const side = across(HOLE_AXIS);
    const dir = HOLE_AXIS.clone().applyAxisAngle(side.clone().cross(HOLE_AXIS).normalize(), LOCKET.hole + 0.25);
    const c = new CharacterController(world, { position: LOCKET.center.clone().addScaledVector(dir, LOCKET.radius), up: dir, forward: HOLE_AXIS.clone().projectOnPlane(dir).normalize(), ...PLAYER });
    frames(world, 0.5);
    expect(c.grounded).toBe(true);
    c.input = { x: 0, z: 1, run: false, jump: false };
    frames(world, 1.2);
    c.input = { x: 0, z: 0, run: false, jump: false };
    frames(world, 2.5);
    expect(owner(c.body.position)).toBe("locket");
    expect(c.grounded).toBe(true);
    expect(c.feet.distanceTo(LOCKET.center)).toBeLessThan(LOCKET.core + 0.3);
  });

  it("carries a jump from on or near the top of the tiny planet up the stream to the hollow one, and nowhere else", () => {
    const jump = (up: Vector3, run: boolean | null) => {
      const { world, owner } = setup();
      const c = new CharacterController(world, { position: SPRIG.center.clone().addScaledVector(up, SPRIG.radius), up, forward: across(up), ...PLAYER });
      frames(world, 0.5);
      let i = 0;
      frames(world, 8, () => (c.input = { x: 0, z: run === null ? 0 : 1, run: !!run, jump: i++ > 30 && i < 45 }));
      return { where: owner(c.body.position), grounded: c.grounded };
    };
    expect(jump(SPRIG_GAP.up, null)).toEqual({ where: "locket", grounded: true });
    const tilt = new Vector3(0, 0, 1).cross(SPRIG_GAP.up).normalize();
    for (const spin of [0, 2.1, 4.2]) expect(jump(SPRIG_GAP.up.clone().applyAxisAngle(tilt, 0.25).applyAxisAngle(SPRIG_GAP.up, spin), null), `near the top ${spin}`).toEqual({ where: "locket", grounded: true });
    for (const angle of [1.4, 2, 2.6]) {
      for (const spin of [0, 2.1, 4.2]) {
        const up = SPRIG_GAP.up.clone().applyAxisAngle(tilt, angle).applyAxisAngle(SPRIG_GAP.up, spin);
        expect(jump(up, false), `walk ${angle} ${spin}`).toEqual({ where: "sprig", grounded: true });
      }
    }
  });
});
