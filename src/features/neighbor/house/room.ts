import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  PlaneGeometry,
  PointLight,
  Quaternion,
  Vector3,
  type Texture,
} from "three";
import { box, type World } from "../../../engine/physics3d";
import { color, faceted, hash, rock, stars, toon, withOutline } from "../../../engine/style";
import { assemble, chamferBox, lathe, part, ring, rod, rgb, tube, type RGB } from "../../../engine/style/shapes";
import { ramps } from "../../../palette";
import { at, BED, DEG, DOOR, HOOKS, READING, ROOM, SAMPLER, SHELF, facing } from "./layout";
import { quietDays, readMonth } from "../days";
import { canvasTexture, hand, ink } from "./text";
import { mix } from "./tint";

const Y = new Vector3(0, 1, 0);
const yawQ = (a: number) => new Quaternion().setFromAxisAngle(Y, a);

function quads(tris: number[]) {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(tris), 3));
  g.computeVertexNormals();
  return g;
}

function quad(out: number[], a: number[], b: number[], c: number[], d: number[]) {
  out.push(...a, ...b, ...c, ...a, ...c, ...d);
}

const DOOR_FLAT = Math.sqrt(ROOM.radius ** 2 - 6.85 ** 2);
const DOOR_FLAT_OUT = Math.sqrt((ROOM.radius + 0.3) ** 2 - 7.15 ** 2);
const HALF = DOOR.width / 2;

export type RoomMode = "home" | "empty" | "half";

interface Seg {
  a: [number, number];
  b: [number, number];
  c: [number, number];
  d: [number, number];
  y0: number;
  y1: number;
  capA?: boolean;
  capB?: boolean;
}

interface Cut {
  angle: number;
  door: boolean;
  inner: number;
  outer: number;
}

const turn = ([x, z]: [number, number], a: number): [number, number] => [x * Math.cos(a) + z * Math.sin(a), z * Math.cos(a) - x * Math.sin(a)];
const doorCut = (angle: number): Cut => ({ angle, door: true, inner: Math.asin(DOOR_FLAT / ROOM.radius), outer: Math.asin(DOOR_FLAT_OUT / (ROOM.radius + 0.3)) });
export const GAP = { angle: 0, half: 0.62 };

function cutsFor(mode: RoomMode): Cut[] {
  if (mode === "home") return [doorCut(0)];
  if (mode === "empty") return [doorCut(0), doorCut(Math.PI)];
  return [{ angle: GAP.angle, door: false, inner: GAP.half, outer: GAP.half }];
}

function wallSegments(mode: RoomMode): Seg[] {
  const cuts = cutsFor(mode);
  const segs: Seg[] = [];
  const pt = (a: number, r: number): [number, number] => [Math.sin(a) * r, Math.cos(a) * r];
  const height = (a: number) => {
    if (mode !== "half") return ROOM.wall;
    const off = Math.abs(Math.atan2(Math.sin(a - GAP.angle), Math.cos(a - GAP.angle))) - GAP.half;
    const k = Math.min(1, off / 1.1);
    return k >= 1 ? ROOM.wall : Math.round((ROOM.wall * (0.42 + 0.58 * k)) / 0.2) * 0.2;
  };
  cuts.forEach((cut, i) => {
    const next = cuts[(i + 1) % cuts.length];
    let end = next.angle;
    while (end <= cut.angle) end += Math.PI * 2;
    const ai = cut.angle + cut.inner;
    const bi = end - next.inner;
    const ao = cut.angle + cut.outer;
    const bo = end - next.outer;
    const n = Math.max(2, Math.round((26 * (bi - ai)) / (2 * Math.PI - 2 * cut.inner)));
    for (let k = 0; k < n; k++) {
      const a0 = ai + ((bi - ai) * k) / n;
      const a1 = ai + ((bi - ai) * (k + 1)) / n;
      const o0 = ao + ((bo - ao) * k) / n;
      const o1 = ao + ((bo - ao) * (k + 1)) / n;
      segs.push({ a: pt(a0, ROOM.radius), b: pt(a1, ROOM.radius), c: pt(o0, ROOM.radius + 0.3), d: pt(o1, ROOM.radius + 0.3), y0: 0, y1: height((a0 + a1) / 2), capA: k === 0 && !cut.door, capB: k === n - 1 && !next.door });
    }
  });
  for (const cut of cuts) {
    if (!cut.door) continue;
    const zi = 6.85;
    const zo = 7.15;
    const flat = (a: [number, number], b: [number, number], c: [number, number], d: [number, number], y0: number) => segs.push({ a: turn(a, cut.angle), b: turn(b, cut.angle), c: turn(c, cut.angle), d: turn(d, cut.angle), y0, y1: ROOM.wall });
    flat([-DOOR_FLAT, zi], [-HALF, zi], [-DOOR_FLAT_OUT, zo], [-HALF, zo], 0);
    flat([-HALF, zi], [HALF, zi], [-HALF, zo], [HALF, zo], DOOR.height);
    flat([HALF, zi], [DOOR_FLAT, zi], [HALF, zo], [DOOR_FLAT_OUT, zo], 0);
  }
  return segs;
}

export function onInnerWall(mode: RoomMode, angle: number, off = 0.006) {
  const dx = Math.sin(angle);
  const dz = Math.cos(angle);
  for (const s of wallSegments(mode)) {
    if (s.y0 > 0) continue;
    const [ax, az] = s.a;
    const ex = s.b[0] - ax;
    const ez = s.b[1] - az;
    const den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = (ax * ez - az * ex) / den;
    const u = (ax * dz - az * dx) / den;
    if (t <= 0 || u < 0 || u > 1) continue;
    const yaw = Math.atan2(-ez, ex);
    const nx = Math.sin(yaw + Math.PI);
    const nz = Math.cos(yaw + Math.PI);
    return { x: dx * t + nx * off, z: dz * t + nz * off, yaw: yaw + Math.PI };
  }
  throw new Error(`no wall at ${angle}`);
}

function wallGeometry(segs: Seg[], mode: RoomMode) {
  const t: number[] = [];
  for (const s of segs) {
    const h = s.y1;
    const [ax, az] = s.a;
    const [bx, bz] = s.b;
    const [cx, cz] = s.c;
    const [dx, dz] = s.d;
    quad(t, [ax, s.y0, az], [bx, s.y0, bz], [bx, h, bz], [ax, h, az]);
    quad(t, [dx, s.y0, dz], [cx, s.y0, cz], [cx, h, cz], [dx, h, dz]);
    quad(t, [ax, h, az], [bx, h, bz], [dx, h, dz], [cx, h, cz]);
    if (s.y0 > 0) quad(t, [ax, s.y0, az], [cx, s.y0, cz], [dx, s.y0, dz], [bx, s.y0, bz]);
    if (s.capA) quad(t, [cx, 0, cz], [ax, 0, az], [ax, h, az], [cx, h, cz]);
    if (s.capB) quad(t, [bx, 0, bz], [dx, 0, dz], [dx, h, dz], [bx, h, bz]);
  }
  for (const cut of cutsFor(mode)) {
    if (!cut.door) continue;
    for (const x of [-HALF, HALF]) {
      const p = (z: number, y: number) => {
        const [rx, rz] = turn([x, z], cut.angle);
        return [rx, y, rz];
      };
      quad(t, p(6.85, 0), p(7.15, 0), p(7.15, DOOR.height), p(6.85, DOOR.height));
    }
  }
  return quads(t);
}

function skirting(segs: Seg[], y0: number, y1: number, inset: number) {
  const t: number[] = [];
  for (const s of segs) {
    if (s.y0 > y0) continue;
    const k = (p: [number, number]) => {
      const r = Math.hypot(p[0], p[1]);
      return [p[0] * (1 - inset / r), p[1] * (1 - inset / r)] as [number, number];
    };
    const [ax, az] = k(s.a);
    const [bx, bz] = k(s.b);
    quad(t, [ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az]);
    quad(t, [ax, y1, az], [bx, y1, bz], [s.b[0], y1, s.b[1]], [s.a[0], y1, s.a[1]]);
  }
  return quads(t);
}

function floorGeometry() {
  const radii = [0, 1.2, 2.4, 3.6, 4.8, 6.0, ROOM.radius + 0.2];
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < radii.length - 1; i++) {
    const tint = i % 2 ? mix("paper-dim", "gold-deep", 0.18) : mix("paper-dim", "muted", 0.1);
    parts.push(part(lathe([[radii[i + 1], 0], [radii[i], 0]], 48), tint, { jitter: 0.06, seed: i }));
  }
  return assemble(parts);
}

function domeProfile(k: number) {
  const phi = (k * Math.PI) / 2;
  return [(ROOM.radius + 0.15) * Math.cos(phi), ROOM.wall + (ROOM.apex - ROOM.wall) * Math.sin(phi)] as [number, number];
}

export const domeHeight = (r: number) => ROOM.wall + (ROOM.apex - ROOM.wall) * Math.sqrt(Math.max(0, 1 - (r / (ROOM.radius + 0.15)) ** 2));

function domeGlass() {
  const profile: [number, number][] = [];
  for (let i = 0; i <= 6; i++) profile.push(domeProfile(i / 6));
  return lathe(profile, 24);
}

function domeRibs(partial: boolean) {
  const parts: BufferGeometry[] = [];
  const steel = mix("dusk", "ink", 0.3);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2 + Math.PI / 12;
    const pts: Vector3[] = [];
    if (partial && (k === 0 || k === 11 || k === 3 || k === 9)) continue;
    for (let i = 0; i <= 8; i++) {
      const [r, y] = domeProfile(i / 8);
      const rr = r - 0.03;
      pts.push(new Vector3(Math.sin(a) * rr, y, Math.cos(a) * rr));
    }
    parts.push(part(tube(pts, 0.05, 14, 5), steel, { jitter: 0.05, seed: k }));
  }
  for (const k of partial ? [0.7] : [0.36, 0.7]) {
    const [r, y] = domeProfile(k);
    parts.push(part(ring(r - 0.03, 0.045, 5, 48), steel, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0], jitter: 0.04 }));
  }
  parts.push(part(ring(ROOM.radius + 0.15, 0.07, 5, 48), steel, { at: [0, ROOM.wall + 0.02, 0], rot: [Math.PI / 2, 0, 0], jitter: 0.04 }));
  parts.push(part(lathe([[0, -0.1], [0.32, -0.08], [0.36, 0], [0.3, 0.08], [0, 0.1]], 12), steel, { at: [0, ROOM.apex - 0.05, 0], jitter: 0.05 }));
  return assemble(parts);
}

function outside() {
  const parts: BufferGeometry[] = [];
  const radii = [ROOM.radius + 0.2, 9, 12, 17, 25, 38, 60, 120];
  const segs = 36;
  const t: number[] = [];
  const height = (ri: number, s: number) => (ri === 0 ? -0.02 : (hash(ri, s % segs, 3) - 0.35) * (0.15 + ri * 0.35) - 0.02);
  for (let i = 0; i < radii.length - 1; i++) {
    for (let s = 0; s < segs; s++) {
      const a0 = (s / segs) * Math.PI * 2;
      const a1 = ((s + 1) / segs) * Math.PI * 2;
      const p = (r: number, a: number, ri: number, si: number) => [Math.sin(a) * r, height(ri, si), Math.cos(a) * r];
      quad(t, p(radii[i], a0, i, s), p(radii[i + 1], a0, i + 1, s), p(radii[i + 1], a1, i + 1, s + 1), p(radii[i], a1, i, s + 1));
    }
  }
  parts.push(part(quads(t), mix("moonlit-lo", "dusk", 0.5), { jitter: 0.12 }));
  for (let i = 0; i < 9; i++) {
    const a = hash(i, 2, 8) * Math.PI * 2;
    const r = 10 + hash(i, 3, 8) * 30;
    const s = 0.4 + hash(i, 4, 8) * 1.6;
    parts.push(part(rock(s, i * 5 + 3, 1, 0.3, 0.6), mix("moonlit-lo", "dusk", 0.35 + 0.2 * hash(i, 1, 1)), { at: [Math.sin(a) * r, s * 0.2, Math.cos(a) * r], jitter: 0.1, seed: i }));
  }
  return assemble(parts);
}

function earth() {
  const g = faceted(new IcosahedronGeometry(1, 2));
  const pos = g.getAttribute("position");
  const colors = new Float32Array(pos.count * 3);
  const sea = color("lagoon-deep").lerp(color("turquoise"), 0.4);
  const land = color("go").lerp(color("lagoon-deep"), 0.35);
  const cloud = color("moonlit-hi");
  const c = new Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    c.set(0, 0, 0);
    for (let k = 0; k < 3; k++) c.add(new Vector3(pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k)).divideScalar(3));
    const n = hash(Math.round(c.x * 3), Math.round(c.y * 3), Math.round(c.z * 3));
    const f = n > 0.72 ? cloud : n > 0.45 ? land : sea;
    const lit = 0.55 + 0.45 * Math.max(0, c.clone().normalize().dot(new Vector3(-0.6, 0.5, 0.6)));
    for (let k = 0; k < 3; k++) colors.set([f.r * lit, f.g * lit, f.b * lit], (i + k) * 3);
  }
  g.setAttribute("color", new BufferAttribute(colors, 3));
  const m = new Mesh(g, new MeshBasicMaterial({ vertexColors: true }));
  m.scale.setScalar(34);
  m.position.set(-210, 250, -470);
  return m;
}

function lantern() {
  const parts: BufferGeometry[] = [];
  const paper = rgb("cream");
  const rib = mix("paper-dim", "gold-deep", 0.3);
  parts.push(part(lathe([[0, -0.24], [0.16, -0.22], [0.27, -0.1], [0.29, 0.04], [0.24, 0.17], [0.13, 0.24], [0, 0.25]], 10), paper, { jitter: 0.04 }));
  const frame = [part(rod(0.15, 0.04, 10), rib, { at: [0, 0.26, 0] }), part(rod(0.12, 0.04, 10), rib, { at: [0, -0.25, 0] })];
  for (const y of [-0.12, 0.02, 0.14]) frame.push(part(ring(0.285 - Math.abs(y) * 0.5, 0.008, 3, 20), rib, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0] }));
  return { paper: assemble(parts), frame: assemble(frame) };
}

function chair() {
  const wood = mix("gold-deep", "ink", 0.35);
  const cushion = mix("turquoise", "lagoon-deep", 0.3);
  const p: BufferGeometry[] = [];
  for (const [x, z] of [
    [-0.32, -0.3],
    [0.32, -0.3],
    [-0.32, 0.28],
    [0.32, 0.28],
  ])
    p.push(part(rod(0.035, 0.36, 6, 0.01, 0.028), wood, { at: [x, 0.18, z] }));
  p.push(part(chamferBox(0.78, 0.1, 0.72, 0.03), wood, { at: [0, 0.4, 0] }));
  p.push(part(chamferBox(0.7, 0.14, 0.64, 0.05), cushion, { at: [0, 0.51, 0.02], jitter: 0.06 }));
  p.push(part(chamferBox(0.76, 0.62, 0.1, 0.04), wood, { at: [0, 0.78, -0.32], rot: [-0.18, 0, 0] }));
  p.push(part(chamferBox(0.66, 0.5, 0.12, 0.05), cushion, { at: [0, 0.8, -0.24], rot: [-0.18, 0, 0], jitter: 0.06 }));
  for (const x of [-0.37, 0.37]) p.push(part(chamferBox(0.08, 0.06, 0.68, 0.02), wood, { at: [x, 0.66, 0] }));
  for (const x of [-0.37, 0.37]) p.push(part(rod(0.025, 0.22, 6), wood, { at: [x, 0.54, 0.26] }));
  p.push(part(chamferBox(0.5, 0.04, 0.4, 0.012), mix("paper-dim", "gold-lo", 0.2), { at: [0.05, 0.6, 0.05], rot: [0, 0.4, 0], jitter: 0.08 }));
  return assemble(p);
}

function sideTable() {
  const wood = mix("gold-deep", "ink", 0.3);
  const p: BufferGeometry[] = [];
  p.push(part(lathe([[0, 0.52], [0.3, 0.52], [0.31, 0.55], [0.29, 0.58], [0, 0.58]], 12), wood, { jitter: 0.05 }));
  p.push(part(rod(0.04, 0.52, 7), wood, { at: [0, 0.26, 0] }));
  p.push(part(lathe([[0, 0], [0.2, 0], [0.18, 0.04], [0.05, 0.06], [0, 0.06]], 10), wood, {}));
  const pot = mix("turquoise", "lagoon-deep", 0.15);
  p.push(part(lathe([[0, 0], [0.07, 0], [0.1, 0.04], [0.1, 0.1], [0.07, 0.14], [0.03, 0.15], [0, 0.15]], 10), pot, { at: [-0.12, 0.58, 0.04], jitter: 0.05 }));
  p.push(part(lathe([[0, 0], [0.035, 0], [0.04, 0.02], [0, 0.03]], 8), rgb("cream"), { at: [-0.12, 0.73, 0.04] }));
  p.push(part(rod(0.016, 0.12, 5), pot, { at: [-0.02, 0.68, 0.04], rot: [0, 0, -1.1] }));
  p.push(part(ring(0.04, 0.01, 4, 10, Math.PI), pot, { at: [-0.21, 0.66, 0.04], rot: [0, 0, Math.PI / 2] }));
  p.push(part(chamferBox(0.16, 0.035, 0.22, 0.01), mix("plum-deep", "dusk", 0.3), { at: [0.12, 0.6, -0.08], rot: [0, 0.3, 0], jitter: 0.06 }));
  p.push(part(chamferBox(0.15, 0.03, 0.21, 0.008), rgb("paper"), { at: [0.12, 0.635, -0.08], rot: [0, 0.3, 0] }));
  return assemble(p);
}

function floorLamp() {
  const metal = mix("dusk", "ink", 0.2);
  const p: BufferGeometry[] = [];
  p.push(part(lathe([[0, 0], [0.18, 0], [0.16, 0.04], [0.03, 0.06], [0, 0.06]], 10), metal, {}));
  p.push(part(rod(0.018, 1.45, 6), metal, { at: [0, 0.75, 0] }));
  const shade = part(lathe([[0.13, 1.6], [0.24, 1.38], [0.22, 1.36], [0.11, 1.58]], 10), rgb("paper"), { jitter: 0.04 });
  return { body: assemble(p), shade };
}

export const SHELF_SIZE = { w: 1.2, h: 1.62, d: 0.3, step: 0.39, board: 0.035 };
const SPINES: RGB[] = [mix("turquoise", "ink", 0.2), mix("plum", "dusk", 0.4), mix("gold-lo", "gold-deep", 0.4), rgb("lagoon-deep"), mix("berry", "plum-deep", 0.5), mix("paper-dim", "muted", 0.3), mix("dusk", "turquoise", 0.4)];
const LOOSE: Record<number, number> = { 1: 5, 3: 4 };

export interface Book {
  x: number;
  y: number;
  w: number;
  h: number;
  d: number;
  tint: RGB;
  seed: number;
  shelf: number;
  loose: boolean;
}

export function shelfBooks(): Book[] {
  const { w, step } = SHELF_SIZE;
  const out: Book[] = [];
  for (let shelf = 0; shelf < 4; shelf++) {
    let x = -w / 2 + 0.05;
    const count = shelf === 2 ? 7 : 11;
    const heights = Array.from({ length: count }, (_, i) => 0.2 + 0.13 * hash(i, shelf, 7)).sort((a, b) => b - a);
    for (let i = 0; i < count; i++) {
      const bw = 0.04 + 0.025 * hash(i, shelf, 3);
      out.push({ x: x + bw / 2, y: 0.04 + shelf * step + heights[i] / 2, w: bw, h: heights[i], d: 0.22, tint: SPINES[(i + shelf * 3) % SPINES.length], seed: i + shelf * 13, shelf, loose: i < (LOOSE[shelf] ?? 0) });
      x += bw + 0.004;
    }
  }
  return out;
}

export const bookGeometry = (b: Book) => part(chamferBox(b.w, b.h, b.d, 0.006), b.tint, { jitter: 0.05, seed: b.seed });

function bookshelf() {
  const wood = mix("gold-deep", "ink", 0.4);
  const p: BufferGeometry[] = [];
  const { w, h, d, step } = SHELF_SIZE;
  for (const x of [-w / 2, w / 2]) p.push(part(chamferBox(0.04, h, d, 0.01), wood, { at: [x, h / 2, 0] }));
  for (let i = 0; i < 5; i++) p.push(part(chamferBox(w, SHELF_SIZE.board, d, 0.008), wood, { at: [0, 0.02 + i * step, 0] }));
  p.push(part(chamferBox(w, h, 0.02, 0), mix("gold-deep", "ink", 0.6), { at: [0, h / 2, -d / 2 + 0.01] }));
  for (const b of shelfBooks()) if (!b.loose) p.push(bookGeometry(b).translate(b.x, b.y, 0.02));
  const pot = mix("paper-dim", "gold-deep", 0.25);
  const y = 0.04 + 2 * step;
  p.push(part(lathe([[0, 0], [0.06, 0], [0.08, 0.1], [0, 0.1]], 8), pot, { at: [0.38, y, 0.02] }));
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    p.push(part(rod(0.022, 0.12, 4, 0.006, 0.004), rgb("lagoon-deep"), { at: [0.38 + Math.cos(a) * 0.03, y + 0.15, 0.02 + Math.sin(a) * 0.03], rot: [Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6] }));
  }
  return assemble(p);
}

function shelfSolids(world: World, angle: number, r: number) {
  const { w, h, d, step, board } = SHELF_SIZE;
  const q = yawQ(facing(angle));
  const base = at(angle, r);
  const put = (x: number, y: number, z: number, sx: number, sy: number, sz: number) => world.add({ shape: box(sx, sy, sz), kind: "static", position: new Vector3(x, y, z).applyQuaternion(q).add(base), quaternion: q });
  for (const x of [-w / 2, w / 2]) put(x, h / 2, 0, 0.05, h, d);
  put(0, h / 2, -d / 2 + 0.01, w, h, 0.03);
  for (let i = 0; i < 5; i++) put(0, 0.02 + i * step, 0, w, board, d);
  const books = shelfBooks();
  for (let shelf = 0; shelf < 4; shelf++) {
    const fixed = books.filter((b) => b.shelf === shelf && !b.loose);
    const x0 = Math.min(...fixed.map((b) => b.x - b.w / 2));
    const x1 = Math.max(...fixed.map((b) => b.x + b.w / 2));
    const top = Math.max(...fixed.map((b) => b.h));
    put((x0 + x1) / 2, 0.04 + shelf * step + top / 2, 0.02, x1 - x0, top, 0.22);
  }
}

function bed() {
  const wood = mix("gold-deep", "ink", 0.35);
  const p: BufferGeometry[] = [];
  p.push(part(chamferBox(2.0, 0.2, 0.95, 0.03), wood, { at: [0, 0.1, 0] }));
  p.push(part(chamferBox(1.92, 0.16, 0.88, 0.06), rgb("moonlit"), { at: [0, 0.28, 0], jitter: 0.04 }));
  p.push(part(chamferBox(0.42, 0.12, 0.66, 0.05), rgb("moonlit-hi"), { at: [-0.7, 0.42, 0], jitter: 0.04 }));
  const blanket = mix("turquoise", "lagoon-deep", 0.25);
  for (let i = 0; i < 3; i++) p.push(part(chamferBox(0.42, 0.045, 0.6, 0.015), i % 2 ? mix("turquoise", "seafoam", 0.25) : blanket, { at: [0.55, 0.385 + i * 0.047, 0], jitter: 0.04 }));
  p.push(part(lathe([[0, 0], [0.09, 0], [0.07, 0.07], [0.03, 0.13], [0.0, 0.16]], 8), mix("plum", "moonlit", 0.4), { at: [-0.7, 0.48, 0.08], rot: [0.3, 0, 0.9], jitter: 0.05 }));
  p.push(part(lathe([[0, 0], [0.025, 0], [0, 0.04]], 6), rgb("cream"), { at: [-0.78, 0.5, 0.08] }));
  return assemble(p);
}

export function slippers(count = 2) {
  const felt = mix("lagoon-deep", "seafoam", 0.35);
  const sole = mix("moonlit-lo", "muted", 0.3);
  const p: BufferGeometry[] = [];
  for (const x of count === 2 ? [-0.08, 0.08] : [0]) {
    p.push(part(chamferBox(0.1, 0.025, 0.26, 0.01), sole, { at: [x, 0.0125, 0] }));
    p.push(part(lathe([[0, 0], [0.05, 0], [0.05, 0.03], [0.04, 0.055], [0, 0.06]], 8), felt, { at: [x, 0.02, 0.06], scale: [1, 1, 1.3], jitter: 0.05 }));
  }
  return assemble(p);
}

function hooks() {
  const wood = mix("gold-deep", "ink", 0.35);
  const p: BufferGeometry[] = [];
  p.push(part(chamferBox(0.7, 0.1, 0.03, 0.01), wood, { at: [0, 1.7, 0] }));
  for (const x of [-0.22, 0, 0.22]) p.push(part(rod(0.015, 0.1, 5), mix("gold-deep", "dusk", 0.2), { at: [x, 1.7, 0.05], rot: [Math.PI / 2 - 0.4, 0, 0] }));
  return assemble(p);
}

export const SCARF = { at: new Vector3(-0.22, 1.42, 0.07), size: new Vector3(0.22, 0.6, 0.08) };

export function scarf() {
  const tint = mix("berry", "plum", 0.45);
  const c = SCARF.at;
  const v = (x: number, y: number, z: number) => new Vector3(x - c.x, y - c.y, z - c.z);
  return assemble([
    part(tube([v(-0.22, 1.71, 0.08), v(-0.27, 1.45, 0.06), v(-0.3, 1.1, 0.04)], 0.04, 6, 4), tint, { scale: [1, 1, 0.5], jitter: 0.05 }),
    part(tube([v(-0.22, 1.71, 0.08), v(-0.17, 1.5, 0.06), v(-0.15, 1.2, 0.05)], 0.04, 6, 4), tint, { scale: [1, 1, 0.5], jitter: 0.05 }),
  ]);
}

function frameAround(w: number, h: number, depth: number, tint: RGB) {
  const t = 0.05;
  return [
    part(chamferBox(w + 2 * t, t, depth, 0.012), tint, { at: [0, h / 2 + t / 2, 0] }),
    part(chamferBox(w + 2 * t, t, depth, 0.012), tint, { at: [0, -h / 2 - t / 2, 0] }),
    part(chamferBox(t, h, depth, 0.012), tint, { at: [-w / 2 - t / 2, 0, 0] }),
    part(chamferBox(t, h, depth, 0.012), tint, { at: [w / 2 + t / 2, 0, 0] }),
  ];
}

function sampler() {
  const { texture } = canvasTexture(512, 384, (g) => {
    g.fillStyle = ink("paper");
    g.fillRect(0, 0, 512, 384);
    g.fillStyle = ink("paper-dim");
    for (let y = 0; y < 384; y += 8) for (let x = (y / 8) % 2 ? 4 : 0; x < 512; x += 8) g.fillRect(x, y, 3, 3);
    hand(g, "QUIET", 256, 150, 112, ink("turquoise"), 0, 600);
    hand(g, "PLEASE", 256, 250, 64, ink("plum-deep"), 0, 600);
    for (let i = 0; i < 7; i++) {
      const x = 60 + i * 65;
      g.fillStyle = ink(i % 2 ? "berry" : "lagoon-deep");
      for (const [dx, dy] of [
        [0, -10],
        [10, 0],
        [0, 10],
        [-10, 0],
      ])
        g.fillRect(x + dx - 4, 330 + dy - 4, 8, 8);
      g.fillStyle = ink("gold-deep");
      g.fillRect(x - 4, 326, 8, 8);
    }
  });
  return texture;
}

function calendar() {
  return canvasTexture(256, 320, (g) => {
    const month = readMonth();
    g.fillStyle = ink("moonlit-hi");
    g.fillRect(0, 0, 256, 320);
    g.fillStyle = ink("turquoise");
    g.fillRect(0, 0, 256, 64);
    hand(g, "QUIET DAYS", 128, 34, 30, ink("moonlit"), 0, 600);
    month.forEach((day, i) => {
      const x = 14 + (i % 6) * 38;
      const y = 76 + Math.floor(i / 6) * 42;
      const today = i === month.length - 1;
      g.strokeStyle = today ? ink("gold-deep") : ink("moonlit-lo");
      g.lineWidth = today ? 3 : 2;
      g.strokeRect(x, y, 34, 38);
      g.font = "700 12px Nunito";
      g.fillStyle = day.claps === null ? ink("moonlit-lo") : ink("muted");
      g.fillText(String(day.date), x + 3, y + 13);
      if (day.claps === null) return;
      if (day.claps > 0) {
        g.strokeStyle = ink("berry");
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(x + 6, y + 8);
        g.lineTo(x + 28, y + 34);
        g.moveTo(x + 28, y + 8);
        g.lineTo(x + 6, y + 34);
        g.stroke();
      } else {
        g.strokeStyle = ink("turquoise");
        g.lineWidth = 3;
        g.beginPath();
        g.arc(x + 20, y + 24, 9, 0, Math.PI * 2);
        g.stroke();
      }
    });
    const quiet = quietDays(month);
    hand(g, `${quiet} of ${month.length}`, 128, 300, 24, quiet ? ink("turquoise") : ink("berry"), -0.03, 700);
  });
}

function wallPlane(texture: Texture, w: number, h: number) {
  const mat = new MeshToonMaterial({ map: texture, color: new Color(1, 1, 1) });
  return new Mesh(new PlaneGeometry(w, h), mat);
}

function onWall(o: { position: Vector3; rotation: { y: number } }, angle: number, r: number, y: number) {
  o.position.copy(at(angle, r, y));
  o.rotation.y = facing(angle);
}

function eggCrate(s: Seg, y0: number, y1: number, inset: number) {
  const t: number[] = [];
  const [ax, az] = s.a;
  const [bx, bz] = s.b;
  const len = Math.hypot(bx - ax, bz - az);
  const nx = -(ax + bx) / 2;
  const nz = -(az + bz) / 2;
  const nl = Math.hypot(nx, nz);
  const ux = nx / nl;
  const uz = nz / nl;
  const cols = Math.max(2, Math.round(len / 0.13));
  const rows = Math.max(2, Math.round((y1 - y0) / 0.13));
  const p = (i: number, j: number) => {
    const u = i / cols;
    const bump = 0.045 * (i % 2 === 0 && j % 2 === 0 ? 1 : i % 2 === 1 && j % 2 === 1 ? 0 : 0.5);
    const d = inset + bump;
    return [ax + (bx - ax) * u + ux * d, y0 + ((y1 - y0) * j) / rows, az + (bz - az) * u + uz * d];
  };
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) quad(t, p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1));
  return quads(t);
}

const FOAM: RGB[] = [mix("plum-deep", "dusk", 0.5), mix("dusk", "ink", 0.2), mix("plum-deep", "ink", 0.35)];

function foam(segs: Seg[]) {
  const parts: BufferGeometry[] = [];
  segs.forEach((s, i) => {
    if (s.y0 > 0 || hash(i, 3, 11) < 0.18) return;
    const top = s.y1 < ROOM.wall ? s.y1 - 0.1 : 0.2 + (ROOM.wall - 0.35) * (hash(i, 4, 11) > 0.3 ? 1 : 0.55);
    parts.push(part(eggCrate(s, 0.18, top, 0.03), FOAM[i % FOAM.length], { jitter: 0.05, seed: i }));
  });
  return assemble(parts);
}

function crate(w: number, h: number, d: number, seed: number) {
  const card = rgb(ramps.leather[0]);
  const tape = mix("paper-dim", "gold-lo", 0.4);
  return assemble([part(chamferBox(w, h, d, 0.015), card, { at: [0, h / 2, 0], jitter: 0.06, seed }), part(chamferBox(w + 0.01, 0.012, 0.09, 0.003), tape, { at: [0, h + 0.002, 0] }), part(chamferBox(0.09, h * 0.4, 0.012, 0.003), tape, { at: [0, h * 0.8, d / 2 + 0.003] })]);
}

export const BOXES: { x: number; z: number; w: number; h: number; d: number; turn: number }[] = [
  { x: 4.6, z: -2.2, w: 0.7, h: 0.5, d: 0.55, turn: 0.3 },
  { x: 4.7, z: -2.25, w: 0.55, h: 0.42, d: 0.45, turn: 0.1 },
  { x: 5.3, z: -1.2, w: 0.6, h: 0.6, d: 0.6, turn: -0.4 },
  { x: -1.6, z: -5.9, w: 0.8, h: 0.55, d: 0.5, turn: 0.15 },
  { x: -0.7, z: -6.1, w: 0.5, h: 0.4, d: 0.45, turn: -0.3 },
];

function brought(group: Group, world: World, vertex: MeshToonMaterial, segs: Seg[], wallMat: MeshToonMaterial) {
  const foamMesh = new Mesh(foam(segs), wallMat);
  foamMesh.name = "foam";
  group.add(foamMesh);

  const chairAt = at(READING.angle, 5.55);
  const chairMesh = withOutline(new Mesh(chair(), vertex));
  chairMesh.position.copy(chairAt);
  chairMesh.rotation.y = facing(READING.angle) + 0.35;
  const tableAt = at(READING.angle + 9 * DEG, 5.2);
  const tableMesh = withOutline(new Mesh(sideTable(), vertex));
  tableMesh.position.copy(tableAt);
  group.add(chairMesh, tableMesh);
  world.add({ shape: box(0.8, 1.0, 0.75), kind: "static", position: chairAt.clone().setY(0.5), quaternion: yawQ(chairMesh.rotation.y) });
  world.add({ shape: box(0.6, 0.6, 0.6), kind: "static", position: tableAt.clone().setY(0.3) });

  const mattress = withOutline(new Mesh(assemble([part(chamferBox(1.92, 0.18, 0.88, 0.06), rgb("moonlit"), { at: [0, 0.09, 0], jitter: 0.04 }), part(chamferBox(0.42, 0.12, 0.66, 0.05), rgb("moonlit-hi"), { at: [-0.7, 0.23, 0], jitter: 0.04 }), part(chamferBox(0.9, 0.05, 0.86, 0.02), mix("turquoise", "lagoon-deep", 0.25), { at: [0.45, 0.2, 0], rot: [0, 0.08, 0], jitter: 0.05 })]), vertex));
  onWall(mattress, BED.angle, 6.15, 0);
  mattress.rotation.y += Math.PI / 2;
  group.add(mattress);
  world.add({ shape: box(1.92, 0.26, 0.88), kind: "static", position: at(BED.angle, 6.15, 0.13), quaternion: yawQ(facing(BED.angle) + Math.PI / 2) });

  BOXES.forEach((b, i) => {
    const stacked = i === 1;
    const m = withOutline(new Mesh(crate(b.w, b.h, b.d, i), vertex));
    m.position.set(b.x, stacked ? BOXES[0].h : 0, b.z);
    m.rotation.y = b.turn;
    group.add(m);
    world.add({ shape: box(b.w, b.h, b.d), kind: "static", position: new Vector3(b.x, (stacked ? BOXES[0].h : 0) + b.h / 2, b.z), quaternion: yawQ(b.turn) });
  });

  const sampFrame = withOutline(new Mesh(assemble(frameAround(0.8, 0.6, 0.04, mix("gold-deep", "ink", 0.3))), vertex));
  const samp = wallPlane(sampler(), 0.8, 0.6);
  const sampGroup = new Group();
  sampGroup.add(sampFrame, samp);
  samp.position.z = 0.005;
  onWall(sampGroup, SAMPLER.angle, 6.82, SAMPLER.height);
  sampGroup.rotation.z = 0.06;
  group.add(sampGroup);
}

export interface Room {
  group: Group;
  lantern: Group;
  lamp: Vector3;
  lights: PointLight[];
  calendar: (() => void) | null;
}

function furnish(group: Group, world: World, vertex: MeshToonMaterial) {
  const chairAt = at(READING.angle, 5.55);
  const chairMesh = withOutline(new Mesh(chair(), vertex));
  chairMesh.position.copy(chairAt);
  chairMesh.rotation.y = facing(READING.angle) + 0.35;
  const tableAt = at(READING.angle + 9 * DEG, 5.2);
  const tableMesh = withOutline(new Mesh(sideTable(), vertex));
  tableMesh.position.copy(tableAt);
  const lampAt = at(READING.angle - 9 * DEG, 6.1);
  const fl = floorLamp();
  const lampBody = withOutline(new Mesh(fl.body, vertex));
  const lampShade = new Mesh(fl.shade, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }));
  lampBody.position.copy(lampAt);
  lampShade.position.copy(lampAt);
  const floorLight = new PointLight(color("gold-hi"), 2.2, 6, 1.5);
  floorLight.position.copy(lampAt).setY(1.42);
  const rug = new Mesh(part(lathe([[1.15, 0], [0.9, 0.004], [0.88, 0.006], [0.6, 0.006], [0.58, 0.008], [0, 0.008]], 16), mix("plum", "paper-dim", 0.45), { jitter: 0.06 }), vertex);
  rug.position.copy(at(READING.angle, 5.0, 0.002));
  group.add(chairMesh, tableMesh, lampBody, lampShade, floorLight, rug);
  world.add({ shape: box(0.8, 1.0, 0.75), kind: "static", position: chairAt.clone().setY(0.5), quaternion: yawQ(chairMesh.rotation.y) });
  world.add({ shape: box(0.6, 0.6, 0.6), kind: "static", position: tableAt.clone().setY(0.3) });
  world.add({ shape: box(0.3, 1.6, 0.3), kind: "static", position: lampAt.clone().setY(0.8) });

  const shelf = withOutline(new Mesh(bookshelf(), vertex));
  onWall(shelf, SHELF.angle, SHELF.r, 0);
  group.add(shelf);
  shelfSolids(world, SHELF.angle, SHELF.r);

  const bedMesh = withOutline(new Mesh(bed(), vertex));
  onWall(bedMesh, BED.angle, 6.2, 0);
  bedMesh.rotation.y += Math.PI / 2;
  group.add(bedMesh);
  world.add({ shape: box(2.0, 0.42, 0.95), kind: "static", position: at(BED.angle, 6.2, 0.21), quaternion: yawQ(facing(BED.angle) + Math.PI / 2) });

  const hook = withOutline(new Mesh(hooks(), vertex));
  onWall(hook, HOOKS.angle, HOOKS.r, 0);
  group.add(hook);

  const sampFrame = withOutline(new Mesh(assemble(frameAround(0.8, 0.6, 0.04, mix("gold-deep", "ink", 0.3))), vertex));
  const samp = wallPlane(sampler(), 0.8, 0.6);
  const sampGroup = new Group();
  sampGroup.add(sampFrame, samp);
  samp.position.z = 0.005;
  onWall(sampGroup, SAMPLER.angle, 6.9, SAMPLER.height);
  const days = calendar();
  const cal = wallPlane(days.texture, 0.36, 0.45);
  const calGroup = new Group();
  const calBack = new Mesh(part(chamferBox(0.38, 0.47, 0.01, 0.003), rgb("moonlit-lo")), vertex);
  calBack.position.z = -0.008;
  calGroup.add(calBack, cal);
  onWall(calGroup, 26 * DEG, 6.88, 1.5);
  group.add(sampGroup, calGroup);
  return { light: floorLight, calendar: days.repaint };
}

export function* growRoom(world: World, mode: RoomMode = "home"): Generator<unknown, Room> {
  const group = new Group();
  const vertex = toon("#ffffff", { vertexColors: true });
  const wallMat = toon("#ffffff", { vertexColors: true });
  wallMat.side = DoubleSide;

  const segs = wallSegments(mode);
  const wall = new Mesh(assemble([part(wallGeometry(segs, mode), mix("paper-dim", "moonlit", 0.35), { jitter: 0.03 }), part(skirting(segs, 0, 0.14, 0.025), mix("gold-deep", "ink", 0.35), { jitter: 0.04 }), part(skirting(segs, 0.96, 1.0, 0.02), mix("gold-deep", "ink", 0.3), { jitter: 0.03 })]), wallMat);
  wall.name = "walls";
  const floor = new Mesh(floorGeometry(), vertex);
  floor.name = "floor";
  group.add(wall, floor);
  yield;

  for (const s of segs) {
    const [ax, az] = s.a;
    const [bx, bz] = s.b;
    const mx = (ax + bx) / 2;
    const mz = (az + bz) / 2;
    const len = Math.hypot(bx - ax, bz - az);
    const r = Math.hypot(mx, mz);
    const h = s.y1 - s.y0;
    world.add({ shape: box(len + 0.06, h, 0.3), kind: "static", position: new Vector3(mx + (mx / r) * 0.15, s.y0 + h / 2, mz + (mz / r) * 0.15), quaternion: yawQ(Math.atan2(bx - ax, bz - az) - Math.PI / 2) });
  }
  world.add({ shape: box(18, 0.6, 18), kind: "static", position: new Vector3(0, -0.3, 0) });
  yield;
  const trim = mix("gold-deep", "ink", 0.35);
  const trims: BufferGeometry[] = [];
  for (const cut of cutsFor(mode)) {
    if (!cut.door) continue;
    const pieces = [
      part(chamferBox(0.09, DOOR.height + 0.09, 0.05, 0.015), trim, { at: [-HALF - 0.045, (DOOR.height + 0.09) / 2, 6.83] }),
      part(chamferBox(0.09, DOOR.height + 0.09, 0.05, 0.015), trim, { at: [HALF + 0.045, (DOOR.height + 0.09) / 2, 6.83] }),
      part(chamferBox(DOOR.width + 0.18, 0.09, 0.05, 0.015), trim, { at: [0, DOOR.height + 0.045, 6.83] }),
    ];
    if (cut.angle === 0) pieces.push(part(chamferBox(0.9, 0.012, 0.55, 0.004), mix("plum", "dusk", 0.35), { at: [0, 0.006, 6.42], jitter: 0.05 }));
    for (const g of pieces) trims.push(g.rotateY(cut.angle));
  }
  if (trims.length) group.add(withOutline(new Mesh(assemble(trims), vertex)));

  const ribs = new Mesh(domeRibs(mode === "half"), vertex);
  ribs.name = "dome-ribs";
  group.add(ribs);
  yield;
  if (mode !== "half") {
    const glass = new Mesh(domeGlass(), new MeshBasicMaterial({ color: color("seafoam"), transparent: true, opacity: 0.07, depthWrite: false, side: DoubleSide }));
    glass.name = "dome-glass";
    glass.renderOrder = 2;
    const ground = new Mesh(outside(), toon("#ffffff", { vertexColors: true }));
    ground.name = "moon-outside";
    yield;
    group.add(glass, ground, stars(700, 900, 4), earth());
    yield;
  }

  const lanternGroup = new Group();
  lanternGroup.position.set(0, ROOM.apex - 0.15, 0);
  const lanternDrop = 2.05;
  const cord = new Mesh(part(rod(0.012, lanternDrop, 4), mix("dusk", "ink", 0.3)), vertex);
  cord.position.y = -lanternDrop / 2;
  const l = lantern();
  const paper = new Mesh(l.paper, new MeshBasicMaterial({ vertexColors: true }));
  const ribsL = new Mesh(l.frame, vertex);
  paper.position.y = ribsL.position.y = -lanternDrop - 0.25;
  lanternGroup.add(cord, paper, ribsL);
  group.add(lanternGroup);
  const lanternLight = new PointLight(color("gold-hi").lerp(color("cream"), 0.5), 14, 20, 1.25);
  lanternLight.position.set(0, ROOM.apex - 0.15 - lanternDrop - 0.25, 0);
  group.add(lanternLight);

  yield;
  const lights = [lanternLight];
  let days: (() => void) | null = null;
  if (mode === "home") {
    const f = furnish(group, world, vertex);
    lights.push(f.light);
    days = f.calendar;
  }
  if (mode === "empty") {
    const slip = withOutline(new Mesh(slippers(1), vertex));
    slip.position.copy(at(-11 * DEG, 6.35));
    slip.rotation.y = facing(-11 * DEG) + 0.5;
    group.add(slip);
  }
  if (mode === "half") brought(group, world, vertex, segs, wallMat);

  const far = mode === "half";
  group.add(new HemisphereLight(far ? new Color(0.95, 0.72, 0.62) : new Color(0.62, 0.66, 0.95), color("paper-dim").multiplyScalar(0.55), far ? 1.25 : 1.15));
  const moonLight = new DirectionalLight(far ? new Color(1, 0.86, 0.72) : new Color(0.8, 0.85, 1), far ? 1.3 : 0.9);
  moonLight.position.set(-20, 30, 12);
  group.add(moonLight);

  return { group, lantern: lanternGroup, lamp: lanternLight.position.clone(), lights, calendar: days };
}
