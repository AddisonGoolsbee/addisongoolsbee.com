import { SphereGeometry, Vector3 } from "three";
import { box, capsule, convex, zone } from "../../../engine/physics3d";
import { mushroom, orient, slab, thistle } from "../kit/art";
import { plume } from "../kit/cues-plume";
import { G, beside, facing, frame, globe, lift, on, rotateDir, turned } from "../kit/place";
import type { Builder, Planet, Spot } from "../kit/types";
import { ORRERY, PEBBLES, PUFFBALL, SQUALL } from "../layout";

export const BOUNCE = 11;
export const ISLAND = { height: 10.7, half: 2.4, thick: 1, round: 1, range: 3.5, at: 1.8, spin: 0.4 };
export const PUFF_RANGE = 12;

function capHull(radius: number) {
  const g = new SphereGeometry(radius, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1);
  const pos = g.getAttribute("position");
  const pts: Vector3[] = [];
  for (let i = 0; i < pos.count; i++) pts.push(new Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)));
  g.dispose();
  return convex(pts);
}

export function shroom(b: Builder, spot: Spot, cap: number, stalk: number, tint: string, speed = BOUNCE, seed = 0) {
  const view = mushroom(b.kit, cap, stalk, tint, seed);
  orient(view.group, spot, -0.05);
  b.add(view.group);
  const q = frame(spot.up);
  b.still(capsule(cap * 0.25, stalk), spot.at.clone().addScaledVector(spot.up, stalk / 2), q);
  const hull = capHull(cap);
  const body = b.still(hull.shape, spot.at.clone().addScaledVector(spot.up, stalk - 0.1).add(hull.center.clone().applyQuaternion(q)), q, { restitution: 0.3 });
  b.bouncy(body, speed);
  return { view, body, top: lift(spot, stalk + cap * 0.5) };
}

export const islandFrame = () => {
  const c = PUFFBALL.center;
  const r = PUFFBALL.radius;
  const back = facing(c, PEBBLES.center, 0.4);
  const arrive = beside(c, r, back, 1.9);
  const path = turned(arrive.up, 1.2).cross(arrive.up).normalize();
  const at = (k: number, side = 0) => rotateDir(rotateDir(arrive.up, path, k), arrive.up.clone().cross(path), side);
  const up = at(ISLAND.at);
  return { back, arrive, at, up, center: c.clone().addScaledVector(up, r + ISLAND.height - ISLAND.thick), quaternion: frame(up, ISLAND.spin) };
};

export const puffball: Planet = {
  id: "puffball",
  name: "Puffball",
  region: "sprig",
  center: PUFFBALL.center,
  size: PUFFBALL.radius,
  build(b) {
    const c = PUFFBALL.center;
    const r = PUFFBALL.radius;
    globe(b, { center: c, radius: r, tint: "plum", floor: "plum-deep", seed: 5.7, range: PUFF_RANGE });
    const isle = islandFrame();
    const { back, at } = isle;
    b.bloom({ id: "puffball-home", pad: on(c, r, back), to: "pebbles:puffball", tint: "seafoam" });
    const arrive = b.spot("pebbles", isle.arrive);
    const jugShroom = on(c, r, at(1.22, -0.08));
    b.arrival(arrive, jugShroom.at);
    const storm = facing(c, SQUALL.center, 0.3);
    b.bloom({ id: "puffball-squall", pad: on(c, r, storm), to: "squall:puffball", tint: "paper" });
    b.spot("squall", beside(c, r, storm, 1.9));

    const a = shroom(b, on(c, r, at(0.42)), 0.8, 0.55, "berry", BOUNCE, 1);
    b.glint(lift(a.top, 5));
    shroom(b, on(c, r, at(0.82, 0.1)), 0.85, 0.9, "gold", BOUNCE, 2);
    const m3 = shroom(b, jugShroom, 0.9, 1.3, "berry", BOUNCE, 3);
    shroom(b, on(c, r, at(1.62)), 1.0, 1.8, "gold", BOUNCE, 4);
    b.checkpoint(on(c, r, at(0.82, -0.2)));

    for (const [k, side, size] of [
      [0.62, 0, 1.2],
      [1.02, 0.04, 1.3],
      [1.42, 0, 1.4],
      [1.62, 0.22, 1.2],
      [1.62, -0.22, 1.2],
      [1.86, 0, 1.4],
      [2.1, 0.16, 1.2],
      [2.1, -0.16, 1.2],
    ]) {
      const s = on(c, r, at(k, side));
      const m = thistle(b.kit, size);
      orient(m, s);
      b.add(m);
      const p = s.at.clone();
      b.hazard({ kind: "thistle", at: p, radius: size, hit: (feet) => feet.distanceTo(p) < size + 0.1 });
    }

    const half = new Vector3(ISLAND.half, ISLAND.thick, ISLAND.half);
    b.zone(zone.box(isle.center, half, { g: G, round: ISLAND.round, range: ISLAND.range, priority: 1, quaternion: isle.quaternion, name: "puffball" }));
    const top = slab(b.kit, ISLAND.half * 2, ISLAND.thick * 2, ISLAND.half * 2, "plum-deep", "seafoam");
    top.position.copy(isle.center);
    top.quaternion.copy(isle.quaternion);
    b.add(top);
    b.still(box(ISLAND.half * 2, ISLAND.thick * 2, ISLAND.half * 2), isle.center, isle.quaternion);
    const roof = { at: isle.center.clone().addScaledVector(isle.up, ISLAND.thick), up: isle.up.clone() };
    const under = { at: isle.center.clone().addScaledVector(isle.up, -ISLAND.thick), up: isle.up.clone().negate() };
    b.beacon("puffball", "Puffball", roof);
    b.glint(lift(under, 0.15));
    plume(b, b.jug(m3.top, 0.75, true));

    const onDir = facing(c, ORRERY.center, 0.4);
    b.bloom({ id: "puffball-on", pad: on(c, r, onDir), to: "orrery:puffball", tint: "gold" });
    b.spot("orrery", beside(c, r, onDir, 1.9));
  },
};
