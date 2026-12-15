import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, Quaternion, RingGeometry, Vector3 } from "three";
import { box, sphere, type World } from "../../../engine/physics3d";
import { color, faceted, hash, rock, stars, toon, withOutline } from "../../../engine/style";
import { assemble, chamferBox, part, rgb, type RGB } from "../../../engine/style/shapes";
import { DOOR } from "../house/layout";
import { HUSH } from "../postcard";
import { CRATE, EDGE_OF_WORLD, RING, RING_CENTRE } from "./layout";

const Y = new Vector3(0, 1, 0);
const mixHex = (a: string, b: string, t: number): RGB => {
  const x = rgb(a);
  const y = rgb(b);
  return [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t];
};

const FLAT = 21;

function ground() {
  const radii = [0, 6, 12, FLAT, 25, 31, 40, 55, 80, 130, 220];
  const segs = 40;
  const t: number[] = [];
  const height = (ri: number, s: number) => {
    const r = radii[ri];
    if (r <= 12) return -0.06;
    if (r <= FLAT) return -0.06 - hash(ri, s % segs, 5) * 0.05;
    const rise = Math.min(1, (r - FLAT) / 30) * 7 * (0.55 + 0.9 * hash(ri, s % segs, 7));
    return r > 100 ? rise - (r - 100) * 0.18 : rise;
  };
  const quad = (a: number[], b: number[], c: number[], d: number[]) => t.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < radii.length - 1; i++) {
    for (let s = 0; s < segs; s++) {
      const a0 = (s / segs) * Math.PI * 2;
      const a1 = ((s + 1) / segs) * Math.PI * 2;
      const p = (ri: number, a: number, si: number) => [Math.sin(a) * radii[ri], height(ri, si), Math.cos(a) * radii[ri]];
      quad(p(i, a0, s), p(i + 1, a0, s), p(i + 1, a1, s + 1), p(i, a1, s + 1));
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(t), 3));
  g.computeVertexNormals();
  return part(g, rgb(HUSH.ground), { jitter: 0.1 });
}

function* scatter(world: World) {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + hash(i, 1, 4) * 0.2;
    const r = EDGE_OF_WORLD - 1 + hash(i, 2, 4) * 3;
    const s = 1.2 + hash(i, 3, 4) * 1.6;
    parts.push(part(rock(s, i * 3 + 5, 1, 0.3, 0.75), mixHex(HUSH["ground-lo"], HUSH.ground, 0.3 * hash(i, 5, 4)), { at: [Math.sin(a) * r, s * 0.3, Math.cos(a) * r], jitter: 0.1, seed: i }));
  }
  yield;
  for (let i = 0; i < 26; i++) {
    const a = hash(i, 6, 4) * Math.PI * 2;
    const r = 9 + hash(i, 7, 4) * 12;
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    if (Math.abs(x) < 8.5 && z > 6) continue;
    const s = 0.12 + hash(i, 8, 4) * 0.4;
    parts.push(part(rock(s, i + 70, 1, 0.3, 0.6), mixHex(HUSH["ground-lo"], HUSH["ground-hi"], hash(i, 9, 4)), { at: [x, s * 0.25, z], jitter: 0.1, seed: i }));
    if (s > 0.3) world.add({ shape: sphere(s * 0.7), kind: "static", position: new Vector3(x, s * 0.2, z) });
  }
  yield;
  const n = 36;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const w = 2 * Math.PI * EDGE_OF_WORLD / n + 0.4;
    world.add({ shape: box(w, 6, 1), kind: "static", position: new Vector3(Math.sin(a) * EDGE_OF_WORLD, 3, Math.cos(a) * EDGE_OF_WORLD), quaternion: new Quaternion().setFromAxisAngle(Y, a) });
  }
  return assemble(parts);
}

function ringBand() {
  const g = new RingGeometry(RING.inner, RING.outer, 160, 6);
  const pos = g.getAttribute("position");
  const colors = new Float32Array(pos.count * 3);
  const hi = color(HUSH.ring);
  const lo = color(HUSH["ring-lo"]);
  const dark = color("night");
  const c = new Color();
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getY(i));
    const band = Math.min(5, Math.floor(((r - RING.inner) / (RING.outer - RING.inner)) * 6));
    c.copy(band === 2 ? dark : band % 2 ? lo : hi);
    if (band === 2) c.lerp(lo, 0.25);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new BufferAttribute(colors, 3));
  const m = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, fog: false }));
  m.position.copy(RING_CENTRE);
  m.rotation.x = RING.tilt;
  m.name = "hush-ring";
  return m;
}

function moon(tint: string, r: number, dir: Vector3) {
  const m = new Mesh(faceted(new IcosahedronGeometry(r, 1)), new MeshBasicMaterial({ color: color(tint), fog: false }));
  m.position.copy(dir.normalize().multiplyScalar(900));
  return m;
}

export function buildSky() {
  const group = new Group();
  group.add(stars(900, 1400, 11), ringBand(), moon(HUSH.moon, 46, new Vector3(0.55, 0.42, -0.72)), moon(HUSH.moonlet, 15, new Vector3(-0.7, 0.2, -0.6)));
  return group;
}

export function* growGround(world: World) {
  const mat = toon("#ffffff", { vertexColors: true });
  const g = new Mesh(ground(), mat);
  g.name = "hush-ground";
  yield;
  const rocks = withOutline(new Mesh(yield* scatter(world), mat));
  world.add({ shape: box(90, 0.6, 90), kind: "static", position: new Vector3(0, -0.3, 0) });
  return [g, rocks];
}

export function buildCrate(world: World) {
  const { door, width, height, depth, wall } = CRATE;
  const half = DOOR.width / 2;
  const body = mixHex("#f2bd2c", "#d9875c", 0.35);
  const trim = rgb("ink");
  const z0 = door - wall / 2;
  const z1 = z0 + depth;
  const zc = (z0 + z1) / 2;
  const side = (width - DOOR.width) / 2;
  const p: BufferGeometry[] = [
    part(chamferBox(side, height, wall, 0.02), body, { at: [-half - side / 2, height / 2, door], jitter: 0.05 }),
    part(chamferBox(side, height, wall, 0.02), body, { at: [half + side / 2, height / 2, door], jitter: 0.05 }),
    part(chamferBox(DOOR.width, height - DOOR.height, wall, 0.02), body, { at: [0, (height + DOOR.height) / 2, door], jitter: 0.05 }),
    part(chamferBox(wall, height, depth, 0.02), body, { at: [-width / 2 + wall / 2, height / 2, zc], jitter: 0.05 }),
    part(chamferBox(wall, height, depth, 0.02), body, { at: [width / 2 - wall / 2, height / 2, zc], jitter: 0.05 }),
    part(chamferBox(width, wall, depth, 0.02), body, { at: [0, height - wall / 2, zc], jitter: 0.05 }),
    part(chamferBox(width, height, wall, 0.02), body, { at: [0, height / 2, z1 - wall / 2], jitter: 0.05 }),
  ];
  for (let i = 0; i < 9; i++) {
    const z = z0 + 0.35 + (i * (depth - 0.7)) / 8;
    for (const x of [-1, 1]) p.push(part(chamferBox(0.06, height - 0.2, 0.12, 0.01), mixHex("#b98a00", "#a85a37", 0.5), { at: [x * (width / 2 + 0.02), height / 2, z] }));
  }
  for (const x of [-half - 0.06, half + 0.06]) p.push(part(chamferBox(0.1, DOOR.height + 0.1, 0.06, 0.015), trim, { at: [x, (DOOR.height + 0.1) / 2, door - wall / 2 - 0.02] }));
  p.push(part(chamferBox(DOOR.width + 0.22, 0.1, 0.06, 0.015), trim, { at: [0, DOOR.height + 0.05, door - wall / 2 - 0.02] }));
  const leaf = part(chamferBox(0.08, height - 0.15, width / 2, 0.02), body, { at: [width / 2 + 0.06, height / 2, door - wall / 2 - width / 4 - 0.05], rot: [0, -0.25, 0], jitter: 0.05 });
  p.push(leaf);
  for (const y of [0.7, 1.6, 2.4]) p.push(part(chamferBox(0.04, 0.05, width / 2 - 0.1, 0.01), trim, { at: [width / 2 + 0.11, y, door - wall / 2 - width / 4 - 0.05], rot: [0, -0.25, 0] }));
  const mesh = new Mesh(assemble(p), toon("#ffffff", { vertexColors: true }));
  mesh.name = "crate";
  const still = { kind: "static" as const };
  world.add({ ...still, shape: box(side, height, wall), position: new Vector3(-half - side / 2, height / 2, door) });
  world.add({ ...still, shape: box(side, height, wall), position: new Vector3(half + side / 2, height / 2, door) });
  world.add({ ...still, shape: box(DOOR.width, height - DOOR.height, wall), position: new Vector3(0, (height + DOOR.height) / 2, door) });
  for (const x of [-1, 1]) world.add({ ...still, shape: box(wall, height, depth), position: new Vector3(x * (width / 2 - wall / 2), height / 2, zc) });
  world.add({ ...still, shape: box(width, height, wall), position: new Vector3(0, height / 2, z1 - wall / 2) });
  world.add({ ...still, shape: box(0.12, height, width / 2), position: new Vector3(width / 2 + 0.06, height / 2, door - wall / 2 - width / 4 - 0.05), quaternion: new Quaternion().setFromAxisAngle(Y, -0.25) });
  return mesh;
}
