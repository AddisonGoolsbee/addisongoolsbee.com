import { BoxGeometry, BufferAttribute, BufferGeometry, Color, Float32BufferAttribute, Group, Matrix4, Mesh, MeshBasicMaterial, Quaternion, Vector3, type Material } from "three";
import { box, type Body, type World } from "../../engine/physics3d";
import { frame } from "../../engine/portal";
import { color, faceted, hash, paint, toon, withOutline } from "../../engine/style";

export type V3 = [number, number, number];
export type Wall = "n" | "s" | "e" | "w";

export const WALL = 0.3;
export const STUB = 0.8;
export const DOOR: [number, number] = [1.1, 2.3];

const Y = new Vector3(0, 1, 0);
const X = new Vector3(1, 0, 0);

const NORMAL: Record<Wall, V3> = { n: [0, 0, -1], s: [0, 0, 1], e: [1, 0, 0], w: [-1, 0, 0] };

export interface Build {
  world: World;
  group: Group;
  origin: Vector3;
  bodies: Body[];
}

const vertexToon = new Map<string, Material>();
const shared = (key: string, make: () => Material) => {
  let m = vertexToon.get(key);
  if (!m) {
    m = make();
    vertexToon.set(key, m);
  }
  return m;
};

export function releaseKit() {
  for (const m of vertexToon.values()) m.dispose();
  vertexToon.clear();
}

export const painted = () => shared("painted", () => toon("#ffffff", { vertexColors: true }));
export const glow = (tint: string) => shared(`glow:${tint}`, () => new MeshBasicMaterial({ color: color(tint), toneMapped: false }));

export function world(b: Build, at: V3) {
  return new Vector3(at[0] + b.origin.x, at[1] + b.origin.y, at[2] + b.origin.z);
}

export function collider(b: Build, size: V3, at: V3, friction = 0.8) {
  const body = b.world.add({ shape: box(...size), kind: "static", position: world(b, at), friction, restitution: 0.1 });
  b.bodies.push(body);
  return body;
}

export function block(b: Build, size: V3, at: V3, tint: string, o: { outline?: boolean; solid?: boolean; jitter?: number } = {}) {
  const mesh = new Mesh(paint(faceted(new BoxGeometry(...size)), tint, o.jitter ?? 0.035), painted());
  mesh.position.copy(world(b, at));
  if (o.outline) withOutline(mesh);
  b.group.add(mesh);
  if (o.solid ?? true) collider(b, size, at);
  return mesh;
}

export function slope(b: Build, size: V3, at: V3, angle: number) {
  const body = b.world.add({ shape: box(...size), kind: "static", position: world(b, at), quaternion: new Quaternion().setFromAxisAngle(X, angle), friction: 0.9, restitution: 0.05 });
  b.bodies.push(body);
  return body;
}

export function footprint(b: Build, at: V3, heading: number, tint = "ink") {
  const print = new Group();
  const sole = new Mesh(new BoxGeometry(0.1, 0.012, 0.17), glow(tint));
  sole.position.z = -0.05;
  const heel = new Mesh(new BoxGeometry(0.085, 0.012, 0.075), glow(tint));
  heel.position.z = 0.09;
  print.add(sole, heel);
  print.position.copy(world(b, at));
  print.rotation.y = heading;
  b.group.add(print);
  return print;
}

export function lamp(b: Build, size: V3, at: V3, tint = "paper") {
  const mesh = new Mesh(new BoxGeometry(...size), glow(tint));
  mesh.position.copy(world(b, at));
  b.group.add(mesh);
  return mesh;
}

export function tiles(b: Build, x0: number, x1: number, z0: number, z1: number, y: number, step: number, a: string, c: string, solid = true) {
  const pos: number[] = [];
  const col: number[] = [];
  const ca = color(a);
  const cb = color(c);
  const tint = new Color();
  for (let x = x0, i = 0; x < x1 - 1e-6; x += step, i++) {
    for (let z = z0, j = 0; z < z1 - 1e-6; z += step, j++) {
      const xe = Math.min(x1, x + step);
      const ze = Math.min(z1, z + step);
      pos.push(x, y, z, x, y, ze, xe, y, ze, x, y, z, xe, y, ze, xe, y, z);
      tint.copy((i + j) % 2 ? ca : cb).multiplyScalar(0.94 + 0.12 * hash(x, z, 3));
      for (let k = 0; k < 6; k++) col.push(tint.r, tint.g, tint.b);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new BufferAttribute(new Float32Array(col), 3));
  g.computeVertexNormals();
  const mesh = new Mesh(g, painted());
  mesh.position.copy(b.origin);
  b.group.add(mesh);
  if (solid) collider(b, [x1 - x0, 0.4, z1 - z0], [(x0 + x1) / 2, y - 0.2, (z0 + z1) / 2]);
  return mesh;
}

export interface Hole {
  wall: Wall;
  at: number;
  size: [number, number];
  sill?: number;
  trim?: string;
}

export interface RoomSpec {
  center: V3;
  size: V3;
  wall: string;
  floor: [string, string];
  ceiling: string;
  holes?: Hole[];
  tile?: number;
  band?: { height: number; tint: string; rail: string };
}

export interface Shell {
  frames: Map<Hole, Matrix4>;
  inner: { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number };
}

export function wallRun(b: Build, axis: "x" | "z", fixed: number, from: number, to: number, y0: number, h: number, holes: Hole[], tint: string, thick = WALL) {
  const piece = (a: number, c: number, ya: number, yb: number) => {
    if (c - a < 1e-3 || yb - ya < 1e-3) return;
    const mid = (a + c) / 2;
    const size: V3 = axis === "x" ? [c - a, yb - ya, thick] : [thick, yb - ya, c - a];
    const at: V3 = axis === "x" ? [mid, (ya + yb) / 2, fixed] : [fixed, (ya + yb) / 2, mid];
    block(b, size, at, tint, { jitter: 0.03 });
  };
  const sorted = [...holes].sort((p, q) => p.at - q.at);
  let cursor = from;
  for (const hole of sorted) {
    const a = hole.at - hole.size[0] / 2;
    const c = hole.at + hole.size[0] / 2;
    const sill = hole.sill ?? 0;
    piece(cursor, a, y0, y0 + h);
    piece(a, c, y0, y0 + sill);
    piece(a, c, y0 + sill + hole.size[1], y0 + h);
    cursor = c;
  }
  piece(cursor, to, y0, y0 + h);
}

export function holeFrame(b: Build, spec: RoomSpec, hole: Hole, out = new Matrix4()) {
  const [cx, cy, cz] = spec.center;
  const [w, , d] = spec.size;
  const n = NORMAL[hole.wall];
  const along = hole.wall === "n" || hole.wall === "s" ? [cx + hole.at, cz + (n[2] * (d + WALL)) / 2] : [cx + (n[0] * (w + WALL)) / 2, cz + hole.at];
  const at: V3 = hole.wall === "n" || hole.wall === "s" ? [along[0], cy + (hole.sill ?? 0), along[1]] : [along[0], cy + (hole.sill ?? 0), along[1]];
  return frame(world(b, at), new Vector3(...n), Y, 1, out);
}

export function stub(b: Build, at: Matrix4, size: [number, number], threshold?: string) {
  const [w, h] = size;
  const into = new Vector3().setFromMatrixColumn(at, 2).negate().normalize();
  const right = new Vector3().setFromMatrixColumn(at, 0).normalize();
  const o = new Vector3().setFromMatrixPosition(at);
  const along = Math.abs(into.x) > 0.5;
  const sx = (a: number, c: number): [number, number] => (along ? [a, c] : [c, a]);
  const local = (v: Vector3): V3 => [v.x - b.origin.x, v.y - b.origin.y, v.z - b.origin.z];
  const span = STUB + WALL / 2;
  const centre = o.clone().addScaledVector(into, (STUB - WALL / 2) / 2);
  const flat = (len: number, across: number, y: number): V3 => {
    const [a, c] = sx(len, across);
    return [a, y, c];
  };
  collider(b, flat(span, w + 0.4, 0.4), local(centre.clone().setY(o.y - 0.2)));
  for (const side of [-1, 1]) collider(b, flat(span, 0.2, h), local(centre.clone().addScaledVector(right, side * (w / 2 + 0.1)).setY(o.y + h / 2)));
  collider(b, flat(span, w + 0.4, 0.2), local(centre.clone().setY(o.y + h + 0.1)));
  if (threshold) block(b, flat(WALL / 2, w, 0.02), local(o.clone().addScaledVector(into, -WALL / 4).setY(o.y + 0.005)), threshold, { solid: false });
}

export function trim(b: Build, at: Matrix4, size: [number, number], tint: string, depth = WALL + 0.06) {
  const [w, h] = size;
  const right = new Vector3().setFromMatrixColumn(at, 0).normalize();
  const o = new Vector3().setFromMatrixPosition(at);
  const along = Math.abs(right.x) < 0.5;
  const local = (v: Vector3): V3 => [v.x - b.origin.x, v.y - b.origin.y, v.z - b.origin.z];
  const t = 0.09;
  for (const side of [-1, 1]) {
    const p = o.clone().addScaledVector(right, side * (w / 2 + t / 2)).setY(o.y + h / 2);
    block(b, along ? [depth, h + t, t] : [t, h + t, depth], local(p), tint, { solid: false, outline: true });
  }
  const top = o.clone().setY(o.y + h + t / 2);
  block(b, along ? [depth, t, w + 2 * t] : [w + 2 * t, t, depth], local(top), tint, { solid: false, outline: true });
}

export function room(b: Build, spec: RoomSpec): Shell {
  const [cx, cy, cz] = spec.center;
  const [w, h, d] = spec.size;
  const holes = spec.holes ?? [];
  const of = (wall: Wall) => holes.filter((x) => x.wall === wall);
  const x0 = cx - w / 2;
  const x1 = cx + w / 2;
  const z0 = cz - d / 2;
  const z1 = cz + d / 2;
  tiles(b, x0, x1, z0, z1, cy, spec.tile ?? 1, spec.floor[0], spec.floor[1]);
  block(b, [w + 2 * WALL, 0.4, d + 2 * WALL], [cx, cy + h + 0.2, cz], spec.ceiling, { jitter: 0.02 });
  wallRun(b, "x", z0 - WALL / 2, x0 - WALL, x1 + WALL, cy, h, of("n").map((x) => ({ ...x, at: x.at + cx })), spec.wall);
  wallRun(b, "x", z1 + WALL / 2, x0 - WALL, x1 + WALL, cy, h, of("s").map((x) => ({ ...x, at: x.at + cx })), spec.wall);
  wallRun(b, "z", x0 - WALL / 2, z0, z1, cy, h, of("w").map((x) => ({ ...x, at: x.at + cz })), spec.wall);
  wallRun(b, "z", x1 + WALL / 2, z0, z1, cy, h, of("e").map((x) => ({ ...x, at: x.at + cz })), spec.wall);
  if (spec.band) {
    const { height, tint, rail } = spec.band;
    const skirt = (axis: "x" | "z", fixed: number, from: number, to: number, list: Hole[]) => {
      const run = (a: number, c: number) => {
        if (c - a < 1e-3) return;
        const mid = (a + c) / 2;
        block(b, axis === "x" ? [c - a, height, 0.06] : [0.06, height, c - a], axis === "x" ? [mid, cy + height / 2, fixed] : [fixed, cy + height / 2, mid], tint, { solid: false });
        block(b, axis === "x" ? [c - a, 0.08, 0.1] : [0.1, 0.08, c - a], axis === "x" ? [mid, cy + height + 0.04, fixed] : [fixed, cy + height + 0.04, mid], rail, { solid: false });
      };
      let cursor = from;
      for (const hole of [...list].sort((p, q) => p.at - q.at)) {
        if ((hole.sill ?? 0) > height) continue;
        run(cursor, hole.at - hole.size[0] / 2 - 0.1);
        cursor = hole.at + hole.size[0] / 2 + 0.1;
      }
      run(cursor, to);
    };
    skirt("x", z0 + 0.03, x0, x1, of("n").map((x) => ({ ...x, at: x.at + cx })));
    skirt("x", z1 - 0.03, x0, x1, of("s").map((x) => ({ ...x, at: x.at + cx })));
    skirt("z", x0 + 0.03, z0, z1, of("w").map((x) => ({ ...x, at: x.at + cz })));
    skirt("z", x1 - 0.03, z0, z1, of("e").map((x) => ({ ...x, at: x.at + cz })));
  }
  const frames = new Map<Hole, Matrix4>();
  for (const hole of holes) {
    const f = holeFrame(b, spec, hole);
    frames.set(hole, f);
    if (hole.trim) trim(b, f, hole.size, hole.trim);
  }
  return { frames, inner: { x0, x1, z0, z1, y0: cy, y1: cy + h } };
}
