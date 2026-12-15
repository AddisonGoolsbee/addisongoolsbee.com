import { CylinderGeometry, LatheGeometry, Matrix4, Mesh, SphereGeometry, Vector2, Vector3 } from "three";
import { TriMesh, box, capsule, convex, flight, solveLaunch, zone } from "../../../engine/physics3d";
import { color, faceted, paint, withOutline } from "../../../engine/style";
import { halo, mushroom, orient, shaded, slab, thistle } from "../kit/art";
import { plume } from "../kit/cues-plume";
import { G, beside, facing, frame, globe, lift, on, rotateDir, turned } from "../kit/place";
import type { Builder, Hop, Planet, Spot } from "../kit/types";
import { ORRERY, PEBBLES, PUFFBALL, SQUALL } from "../layout";

export const BOUNCE = 11;
export const ISLAND = { height: 10.7, half: 2.4, thick: 1, round: 1, range: 3.5, at: 1.8, spin: 0.4 };
export const PUFF_RANGE = 12;
const Z = new Vector3(0, 0, 1);

function capHull(radius: number) {
  const g = new SphereGeometry(radius, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1);
  const pos = g.getAttribute("position");
  const pts: Vector3[] = [];
  for (let i = 0; i < pos.count; i++) pts.push(new Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)));
  g.dispose();
  return convex(pts);
}

export const CAPS = {
  near: { k: 0.42, side: 0, cap: 0.8, stalk: 0.55 },
  step: { k: 0.82, side: 0, cap: 0.85, stalk: 0.9 },
  jug: { k: 1.22, side: -0.08, cap: 1.25, stalk: 1.3 },
  tall: { k: 1.62, side: 0, cap: 1.0, stalk: 1.8 },
};
export const HOP = 0.9;
export const ARRIVE_TURN = 0.2;
const HOP_FROM = 0.55;
export const CUP = { floor: 0.3, lip: 0.55, wall: 0.16, open: (2 * Math.PI) / 3, jug: 0.35, land: 0.25 };

type Cap = (typeof CAPS)[keyof typeof CAPS];

export const capTop = (spot: Spot, c: Cap): Spot => lift(spot, c.stalk - 0.1 + 0.55 * c.cap);

export function shroom(b: Builder, spot: Spot, c: Cap, tint: string, boost: number | Hop, seed = 0) {
  const view = mushroom(b.kit, c.cap, c.stalk, tint, seed);
  orient(view.group, spot, -0.05);
  b.add(view.group);
  const q = frame(spot.up);
  b.still(capsule(c.cap * 0.25, c.stalk), spot.at.clone().addScaledVector(spot.up, c.stalk / 2), q);
  const hull = capHull(c.cap);
  const body = b.still(hull.shape, spot.at.clone().addScaledVector(spot.up, c.stalk - 0.1).add(hull.center.clone().applyQuaternion(q)), q, { restitution: 0.3 });
  const top = capTop(spot, c);
  b.bouncy(body, boost);
  const ring = halo("gold", c.cap * 0.7, 0.75);
  ring.position.copy(top.at).addScaledVector(top.up, 0.06);
  ring.quaternion.setFromUnitVectors(Z, top.up);
  b.add(ring);
  return { view, body, top };
}

const cupFloorProfile = (rim: number) => [new Vector2(0, CUP.floor), new Vector2(0, 0), new Vector2(rim * 0.55, 0.08), new Vector2(rim, CUP.floor - 0.06), new Vector2(rim, CUP.floor), new Vector2(0, CUP.floor)];
const cupLipProfile = (rim: number) => [new Vector2(rim - CUP.wall, CUP.floor + CUP.lip), new Vector2(rim - CUP.wall, CUP.floor), new Vector2(rim, CUP.floor - 0.06), new Vector2(rim, CUP.floor + CUP.lip), new Vector2(rim - CUP.wall, CUP.floor + CUP.lip)];

export const cupFloor = (spot: Spot, c: Cap, toward: Vector3, out: number): Spot => {
  const lean = toward.clone().sub(spot.at).projectOnPlane(spot.up).normalize();
  return { at: spot.at.clone().addScaledVector(spot.up, c.stalk - 0.05 + CUP.floor).addScaledVector(lean, out), up: spot.up.clone() };
};

function cup(b: Builder, spot: Spot, c: Cap, open: Vector3) {
  const q = frame(spot.up);
  const stem = shaded(b.kit, new CylinderGeometry(c.cap * 0.22, c.cap * 0.32, c.stalk, 6).translate(0, c.stalk / 2, 0), "paper-dim", 0.06);
  orient(stem, spot, -0.05);
  b.add(stem);
  b.still(capsule(c.cap * 0.25, c.stalk), spot.at.clone().addScaledVector(spot.up, c.stalk / 2), q);
  const base = spot.at.clone().addScaledVector(spot.up, c.stalk - 0.05);
  const matrix = new Matrix4().compose(base, q, new Vector3(1, 1, 1));
  const local = open.clone().sub(base).applyQuaternion(q.clone().invert());
  const facing = Math.atan2(local.x, local.z);
  const gap = CUP.open / 2;
  for (const [geometry, cream] of [
    [new LatheGeometry(cupFloorProfile(c.cap), 12), (p: Vector3) => p.y > CUP.floor - 0.02 && Math.hypot(p.x, p.z) < c.cap - CUP.wall],
    [new LatheGeometry(cupLipProfile(c.cap), 9, facing + gap, Math.PI * 2 - 2 * gap), (p: Vector3) => p.y > CUP.floor + CUP.lip - 0.02],
  ] as const) {
    b.mesh(TriMesh.fromGeometry(geometry, matrix, { cell: 1, friction: 0.9, restitution: 0.05 }));
    const mesh = withOutline(new Mesh(paint(faceted(geometry), "berry", 0.08, (p) => (cream(p) ? color("cream") : null)), b.kit.lit));
    mesh.applyMatrix4(matrix);
    b.add(mesh);
  }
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
    const jugShroom = on(c, r, at(CAPS.jug.k, CAPS.jug.side));
    b.arrival(arrive, on(c, r, at(CAPS.jug.k, CAPS.jug.side + ARRIVE_TURN)).at);
    const storm = facing(c, SQUALL.center, 0.3);
    b.bloom({ id: "puffball-squall", pad: on(c, r, storm), to: "squall:puffball", tint: "paper" });
    b.spot("squall", beside(c, r, storm, 1.9));

    const spots = { near: on(c, r, at(CAPS.near.k, CAPS.near.side)), step: on(c, r, at(CAPS.step.k, CAPS.step.side)), tall: on(c, r, at(CAPS.tall.k, CAPS.tall.side)) };
    const stepTop = capTop(spots.step, CAPS.step);
    const landing = cupFloor(jugShroom, CAPS.jug, spots.step.at, CUP.land);
    const a = shroom(b, spots.near, CAPS.near, "berry", { to: stepTop, time: HOP }, 1);
    const ride = b.character.ride;
    const rim = isle.arrive.at.clone().sub(a.top.at).projectOnPlane(a.top.up).setLength(HOP_FROM);
    const from = a.top.at.clone().add(rim).addScaledVector(a.top.up, ride - 0.55 * (CAPS.near.cap - Math.sqrt(CAPS.near.cap ** 2 - HOP_FROM ** 2)));
    const h = b.world.fixed / b.world.substeps;
    const mid = flight(b.world.zones, from, solveLaunch(b.world.zones, from, stepTop.at.clone().addScaledVector(stepTop.up, ride - 0.25), HOP, h), HOP / 2, h);
    const over = mid.clone().sub(c).normalize();
    b.glint({ at: mid.addScaledVector(over, -0.4 * ride - 0.55), up: over });
    shroom(b, spots.step, CAPS.step, "gold", { to: landing, time: HOP }, 2);
    cup(b, jugShroom, CAPS.jug, spots.step.at);
    shroom(b, spots.tall, CAPS.tall, "gold", BOUNCE, 4);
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
    plume(b, b.jug(cupFloor(jugShroom, CAPS.jug, spots.step.at, -CUP.jug), 0.75, true));

    const onDir = facing(c, ORRERY.center, 0.4);
    b.bloom({ id: "puffball-on", pad: on(c, r, onDir), to: "orrery:puffball", tint: "gold" });
    b.spot("orrery", beside(c, r, onDir, 1.9));
  },
};
