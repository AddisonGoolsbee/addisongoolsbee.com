import { describe, expect, it } from "vitest";
import { Box3, Quaternion, Vector3 } from "three";
import { aimPlane, flight, gravityAt, solveLaunch, zone, zoneAt } from "../../src/engine/physics3d";

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const at = (zones: Parameters<typeof gravityAt>[0], p: Vector3) => gravityAt(zones, p, new Vector3());
const close = (a: Vector3, b: Vector3, digits = 5) => {
  expect(a.x).toBeCloseTo(b.x, digits);
  expect(a.y).toBeCloseTo(b.y, digits);
  expect(a.z).toBeCloseTo(b.z, digits);
};

describe("gravity zones", () => {
  it("sphere: the same pull toward the centre at any height inside its range, none past it", () => {
    const z = [zone.sphere(v(0, 0, 0), 4, { g: 13, range: 10 })];
    for (const h of [0, 0.5, 3, 9.9]) close(at(z, v(0, 4 + h, 0)), v(0, -13, 0));
    close(at(z, v(0, 0, -6)), v(0, 0, 13));
    close(at(z, v(0, 14.1, 0)), v(0, 0, 0));
    expect(zoneAt(z, v(0, 14.1, 0))).toBeNull();
  });

  it("shell: the same push away from the centre everywhere inside, none outside", () => {
    const z = [zone.shell(v(0, 0, 0), 8, { g: 9, range: 6 })];
    for (const r of [2.1, 5, 7.9]) close(at(z, v(r, 0, 0)), v(9, 0, 0));
    close(at(z, v(0, -7, 0)), v(0, -9, 0));
    close(at(z, v(1.9, 0, 0)), v(0, 0, 0));
    close(at(z, v(8.5, 0, 0)), v(0, 0, 0));
  });

  it("cylinder: pulls to the axis along its side, straight down on a flat cap, round over the rim", () => {
    const z = [zone.cylinder(v(0, -5, 0), v(0, 5, 0), 3, { g: 10, range: 4, round: 0.5 })];
    for (const r of [3, 4, 6.9]) close(at(z, v(r, 1, 0)), v(-10, 0, 0));
    for (const h of [0, 2, 3.9]) close(at(z, v(1, 5 + h, 0)), v(0, -10, 0));
    const rim = at(z, v(3.5, 5.5, 0));
    expect(rim.length()).toBeCloseTo(10, 5);
    expect(rim.x).toBeCloseTo(rim.y, 5);
    expect(rim.x).toBeLessThan(0);
    close(at(z, v(0, 9.6, 0)), v(0, 0, 0));
    close(at(z, v(7.1, 0, 0)), v(0, 0, 0));
  });

  it("box: face normals on the faces, rounding smoothly over edges and corners", () => {
    const z = [zone.box(v(0, 0, 0), v(3, 3, 3), { g: 12, range: 4, round: 1 })];
    close(at(z, v(0.5, 3.9, -1)), v(0, -12, 0));
    close(at(z, v(0, 0, 6.9)), v(0, 0, -12));
    const edge = at(z, v(3.6, 3.6, 0));
    expect(edge.length()).toBeCloseTo(12, 5);
    close(edge.clone().normalize(), v(-1, -1, 0).normalize());
    const corner = at(z, v(3.5, 3.5, 3.5));
    close(corner.clone().normalize(), v(-1, -1, -1).normalize());
    let last = at(z, v(1.5, 3.9, 0)).normalize();
    for (let a = 0; a <= Math.PI / 2; a += 0.02) {
      const p = v(2 + 1.9 * Math.sin(a), 2 + 1.9 * Math.cos(a), 0);
      const g = at(z, p).normalize();
      expect(g.angleTo(last)).toBeLessThan(0.05);
      last = g;
    }
    close(at(z, v(0, 7.1, 0)), v(0, 0, 0));
  });

  it("box: turns with its quaternion", () => {
    const q = new Quaternion().setFromAxisAngle(v(0, 0, 1), Math.PI / 4);
    const z = [zone.box(v(0, 0, 0), v(2, 2, 2), { g: 10, range: 3, quaternion: q })];
    close(at(z, v(0, 2.5, 0).applyQuaternion(q)), v(0, -10, 0).applyQuaternion(q));
  });

  it("plane: a fixed pull inside its region, none outside, re-aimed at run time", () => {
    const p = zone.plane(v(0, 0, -6), new Box3(v(-1, -1, -1), v(1, 1, 1)));
    close(at([p], v(0.9, 0, 0)), v(0, 0, -6));
    close(at([p], v(1.1, 0, 0)), v(0, 0, 0));
    aimPlane(p, v(3, 0, 0));
    close(at([p], v(0, 0, 0)), v(3, 0, 0));
    close(at([zone.plane(v(0, -9.8, 0))], v(1e4, -1e4, 3)), v(0, -9.8, 0));
  });

  it("spin: omega squared r straight out from the axis", () => {
    close(at([zone.spin(v(0, 0, 0), v(0, 0, 1), 2)], v(3, 0, 7)), v(12, 0, 0));
  });

  it("never adds zones up: overlapping zones give one pull, the higher priority's", () => {
    const a = zone.sphere(v(0, 0, 0), 4, { g: 10, range: 20 });
    const b = zone.sphere(v(10, 0, 0), 4, { g: 10, range: 20 });
    const top = zone.plane(v(0, -3, 0), new Box3(v(4, -2, -2), v(6, 2, 2)), { priority: 1 });
    for (const x of [-6, 2, 4.5, 5.5, 8, 16]) expect(at([a, b], v(x, 1, 0)).length()).toBeCloseTo(10, 5);
    close(at([a, b, top], v(5, 0, 0)), v(0, -3, 0));
    expect(zoneAt([a, b, top], v(5, 3, 0))).not.toBe(top);
  });

  it("breaks ties between equal priorities by the nearest surface", () => {
    const a = zone.sphere(v(0, 0, 0), 4, { g: 10, range: 20, name: "a" });
    const b = zone.sphere(v(14, 0, 0), 2, { g: 10, range: 20, name: "b" });
    expect(zoneAt([a, b], v(7.9, 0, 0))!.name).toBe("a");
    expect(zoneAt([a, b], v(8.1, 0, 0))!.name).toBe("b");
    expect(zoneAt([b, a], v(7.9, 0, 0))!.name).toBe("a");
  });

  it("switches off and on, and clips any kind to a region", () => {
    const a = zone.sphere(v(0, 0, 0), 4, { g: 10, range: 10 });
    const magnet = zone.sphere(v(0, 7, 0), 1, { g: 20, range: 4, priority: 1, on: false });
    close(at([a, magnet], v(0, 5, 0)), v(0, -10, 0));
    magnet.on = true;
    close(at([a, magnet], v(0, 5, 0)), v(0, 20, 0));
    const half = zone.sphere(v(0, 0, 0), 4, { g: 5, range: 10, priority: 1, region: new Box3(v(0, -20, -20), v(20, 20, 20)) });
    close(at([a, half], v(6, 0, 0)), v(-5, 0, 0));
    close(at([a, half], v(-6, 0, 0)), v(10, 0, 0));
  });

  it("solves a launch across empty space between two zones, coasting between them", () => {
    const zones = [zone.sphere(v(0, 0, 0), 3, { g: 9, range: 3 }), zone.sphere(v(16, 0, 0), 2, { g: 9, range: 3 })];
    close(at(zones, v(8, 0, 0)), v(0, 0, 0));
    const from = v(0, 3.9, 0);
    const to = v(16, 2.9, 0);
    const vel = solveLaunch(zones, from, to, 2);
    expect(flight(zones, from, vel, 2, 1 / 120).distanceTo(to)).toBeLessThan(0.05);
  });
});
