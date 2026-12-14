import { AdditiveBlending, Box3, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, Quaternion, RingGeometry, Vector3 } from "three";
import { TriMesh, zone, type World, type Zone } from "../../engine/physics3d";
import { color, faceted, paint, rock, stars, toon, withOutline } from "../../engine/style";
import { PASSAGE, ROOM } from "./room";

export interface Planetoid {
  name: string;
  center: Vector3;
  radius: number;
  mesh: Mesh;
}

export interface Pad {
  id: string;
  at: Vector3;
  up: Vector3;
  to: Vector3;
  toUp: Vector3;
  time: number;
  ring: Mesh;
}

const Y = new Vector3(0, 1, 0);

export const ORBIT = {
  pebble: { center: new Vector3(0, 1.5, -21), radius: 3.4, strength: 9, range: 10 },
  kumquat: { center: new Vector3(10, 6.5, -31), radius: 2.5, strength: 8, range: 7.5 },
};

export function zones(): Zone[] {
  const room = new Box3(new Vector3(-ROOM.halfX, -1, -ROOM.halfZ), new Vector3(ROOM.halfX, ROOM.height, PASSAGE.end)).expandByScalar(2.2);
  const p = ORBIT.pebble;
  const k = ORBIT.kumquat;
  return [
    zone.plane(new Vector3(0, -9.81, 0), room, { priority: 1, name: "room" }),
    zone.sphere(p.center, p.radius, { g: p.strength, range: p.range - p.radius, name: "pebble" }),
    zone.sphere(k.center, k.radius, { g: k.strength, range: k.range - k.radius, name: "kumquat" }),
  ];
}

function planetoid(world: World, group: Group, name: string, center: Vector3, radius: number, tint: string, floor: string, seed: number): Planetoid {
  const geometry = rock(radius, seed, 2, 0.05, 1);
  paint(geometry, tint, 0.07, (c) => (Math.sin(c.x * 1.7 + seed) * Math.cos(c.z * 1.3) > 0.55 ? color(floor) : null));
  const mesh = withOutline(new Mesh(geometry, toon("#ffffff", { vertexColors: true })));
  mesh.position.copy(center);
  mesh.updateMatrixWorld();
  group.add(mesh);
  world.addMesh(TriMesh.fromGeometry(geometry, mesh.matrixWorld, { cell: 1.5, friction: 0.9, restitution: 0.2 }));
  return { name, center, radius, mesh };
}

function surface(p: Planetoid, dir: Vector3, world: World) {
  const d = dir.clone().normalize();
  const from = p.center.clone().addScaledVector(d, p.radius * 2);
  return world.raycast(from, d.clone().negate(), p.radius * 2)!.point;
}

function padMesh(group: Group, at: Vector3, up: Vector3) {
  const q = new Quaternion().setFromUnitVectors(Y, up);
  const base = new Mesh(faceted(new CylinderGeometry(0.6, 0.7, 0.14, 8)), toon("night"));
  base.position.copy(at).addScaledVector(up, 0.02);
  base.quaternion.copy(q);
  const ring = new Mesh(new RingGeometry(0.36, 0.52, 8), new MeshBasicMaterial({ color: color("gold"), transparent: true, opacity: 0.9, side: DoubleSide }));
  ring.position.copy(at).addScaledVector(up, 0.1);
  ring.quaternion.copy(q).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2));
  const glow = new Mesh(new CircleGeometry(0.34, 8), new MeshBasicMaterial({ color: color("gold"), transparent: true, opacity: 0.4, blending: AdditiveBlending, depthWrite: false }));
  glow.position.copy(ring.position).addScaledVector(up, -0.005);
  glow.quaternion.copy(ring.quaternion);
  group.add(base, ring, glow);
  return ring;
}

export function buildOrbit(world: World, roomPad: Vector3, roomRing: Mesh) {
  const group = new Group();
  const p = ORBIT.pebble;
  const k = ORBIT.kumquat;
  const pebble = planetoid(world, group, "pebble", p.center, p.radius, "moon", "paper-dim", 2.3);
  const kumquat = planetoid(world, group, "kumquat", k.center, k.radius, "gold", "gold-deep", 7.1);
  const far = new Mesh(paint(rock(14, 4.4, 2, 0.06, 1), "moon", 0.06), toon("#ffffff", { vertexColors: true }));
  far.position.set(-46, -16, -120);
  group.add(far, stars(900, 2600));

  const pebbleTop = surface(pebble, new Vector3(0, 1, 0.15), world);
  const toKumquat = k.center.clone().sub(p.center).normalize();
  const pebblePadDir = toKumquat.clone().add(new Vector3(0, 0.8, 0)).normalize();
  const pebblePad = surface(pebble, pebblePadDir, world);
  const kumquatTop = surface(kumquat, new Vector3(-0.35, 1, 0.1), world);
  const kumquatPadDir = new Vector3(-0.4, 0.75, 0.6).normalize();
  const kumquatPad = surface(kumquat, kumquatPadDir, world);
  const home = new Vector3(0.4, 0, -4.2);
  const up = (pt: Vector3, c: Vector3) => pt.clone().sub(c).normalize();
  const pads: Pad[] = [
    { id: "bay", at: roomPad, up: Y.clone(), to: pebbleTop, toUp: up(pebbleTop, p.center), time: 2, ring: roomRing },
    {
      id: "pebble",
      at: pebblePad,
      up: up(pebblePad, p.center),
      to: kumquatTop,
      toUp: up(kumquatTop, k.center),
      time: 2,
      ring: padMesh(group, pebblePad, up(pebblePad, p.center)),
    },
    {
      id: "kumquat",
      at: kumquatPad,
      up: up(kumquatPad, k.center),
      to: home,
      toUp: Y.clone(),
      time: 2.2,
      ring: padMesh(group, kumquatPad, up(kumquatPad, k.center)),
    },
  ];
  return { group, planetoids: [pebble, kumquat], pads };
}
