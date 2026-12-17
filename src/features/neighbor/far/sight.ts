import { BufferAttribute, DoubleSide, Group, IcosahedronGeometry, Mesh, Quaternion, RingGeometry, SphereGeometry, Vector3 } from "three";
import { frameOf } from "../../../engine/portals";
import { color, faceted, hash, paint, toon, withOutline } from "../../../engine/style";
import { MOON_TURN, fromMoon } from "../../../worlds/galaxy/sky";
import { HUSH } from "../postcard";

const door = frameOf("neighbor-door", "moon");
const OUT = new Vector3(...door.up);
const UP = new Vector3(...door.forward);
const HOUSE = new Vector3(...door.origin);
const ELEVATION = (50 * Math.PI) / 180;
const SWING = (-60 * Math.PI) / 180;
const DISTANCE = 700;

export const FAR_PLANET = {
  radius: 34,
  ring: { inner: 1.3, outer: 1.76, squash: 0.26, angle: -0.32 },
  moon: { at: [1.94, 1.15, -0.6], radius: 0.23 },
  moonlet: { at: [-1.67, -1.03, 0.8], radius: 0.12 },
  dome: { tilt: 0.32, radius: 0.106 },
};

export const FAR_VIEW = OUT.clone().applyAxisAngle(UP, SWING).multiplyScalar(Math.cos(ELEVATION)).addScaledVector(UP, Math.sin(ELEVATION)).normalize();
export const FAR_MOON = HOUSE.clone().addScaledVector(FAR_VIEW, DISTANCE);
export const FAR_GALAXY = fromMoon(FAR_MOON.toArray());

const SKY_UP = UP.clone().addScaledVector(FAR_VIEW, -UP.dot(FAR_VIEW)).normalize();
const RIGHT = FAR_VIEW.clone().cross(SKY_UP).normalize();
const onCard = (x: number, y: number, z: number, r: number) => RIGHT.clone().multiplyScalar(x * r).addScaledVector(SKY_UP, y * r).addScaledVector(FAR_VIEW, -z * r);

function body(r: number) {
  const lo = color(HUSH["ground-lo"]);
  const hi = color(HUSH["ground-hi"]);
  const g = paint(faceted(new IcosahedronGeometry(r, 1)), HUSH.ground, 0.05, (c) => {
    const k = hash(Math.round(c.x * 3), Math.round(c.y * 3), Math.round(c.z * 3));
    return k < 0.25 ? lo.clone() : k > 0.8 ? hi.clone() : null;
  });
  return withOutline(new Mesh(g, toon("#ffffff", { vertexColors: true })));
}

function ring(r: number) {
  const { inner, outer, squash, angle } = FAR_PLANET.ring;
  const segments = 56;
  const g = new RingGeometry(inner * r, outer * r, segments, 1).toNonIndexed();
  const pos = g.getAttribute("position");
  const colors = new Float32Array(pos.count * 3);
  const tints = [color(HUSH.ring), color(HUSH["ring-lo"])];
  for (let i = 0; i < pos.count; i += 3) {
    const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const seg = Math.floor(((Math.atan2(cy, cx) + Math.PI * 2) % (Math.PI * 2)) / ((Math.PI * 2) / segments));
    const c = tints[seg % 3 === 1 ? 1 : 0];
    for (let k = 0; k < 3; k++) colors.set([c.r, c.g, c.b], (i + k) * 3);
  }
  g.setAttribute("color", new BufferAttribute(colors, 3));
  g.computeVertexNormals();
  const m = toon("#ffffff", { vertexColors: true });
  m.side = DoubleSide;
  const mesh = new Mesh(g, m);
  const major = RIGHT.clone().multiplyScalar(Math.cos(angle)).addScaledVector(SKY_UP, -Math.sin(angle));
  const minor = SKY_UP.clone().multiplyScalar(Math.cos(angle)).addScaledVector(RIGHT, Math.sin(angle));
  const normal = minor.multiplyScalar(Math.sqrt(1 - squash * squash)).addScaledVector(FAR_VIEW, -squash).normalize();
  const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), normal);
  const x = new Vector3(1, 0, 0).applyQuaternion(turn);
  const spin = Math.atan2(x.clone().cross(major).dot(normal), x.dot(major));
  mesh.quaternion.copy(new Quaternion().setFromAxisAngle(normal, spin).multiply(turn));
  mesh.name = "far-planet-ring";
  return mesh;
}

function satellite(tint: string, r: number, at: number[], planet: number, seed: number) {
  const g = paint(faceted(new IcosahedronGeometry(r, 1)), tint, 0.06, (c) => (hash(Math.round(c.x * 9 + seed), Math.round(c.y * 9), Math.round(c.z * 9)) < 0.18 ? color("moonlit-lo") : null));
  const m = withOutline(new Mesh(g, toon("#ffffff", { vertexColors: true })));
  m.position.copy(onCard(at[0], at[1], at[2], planet));
  return m;
}

function home(r: number) {
  const { tilt, radius } = FAR_PLANET.dome;
  const up = SKY_UP.clone().applyAxisAngle(FAR_VIEW, -tilt).normalize();
  const group = new Group();
  const dome = new Mesh(faceted(new SphereGeometry(radius * r, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2)), toon("moonlit-hi"));
  const crate = new Mesh(faceted(new IcosahedronGeometry(radius * r * 0.5, 0)), toon("gold-lo"));
  crate.position.set(radius * r * 1.5, radius * r * 0.25, 0);
  group.add(dome, crate);
  group.position.copy(up).multiplyScalar(r * 0.97);
  group.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), up);
  group.name = "far-planet-home";
  return group;
}

export function buildFarPlanet(where: "moon" | "galaxy") {
  const r = FAR_PLANET.radius;
  const group = new Group();
  group.name = "far-planet";
  group.add(body(r), ring(r), home(r));
  group.add(satellite(HUSH.moon, FAR_PLANET.moon.radius * r, FAR_PLANET.moon.at, r, 3));
  group.add(satellite(HUSH.moonlet, FAR_PLANET.moonlet.radius * r, FAR_PLANET.moonlet.at, r, 7));
  if (where === "moon") group.position.copy(FAR_MOON);
  else {
    group.position.copy(FAR_GALAXY);
    group.quaternion.copy(MOON_TURN);
  }
  return group;
}
