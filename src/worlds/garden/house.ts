import * as THREE from "three";
import { box, convex, type Shape as BodyShape } from "../../engine/physics3d";
import { hsl, Shape, type Materials } from "./kit";
import { BEDS, CATWALK, CORRIDOR, DOOR, ELDER, HANGING, HATCH, LEDGE, NEST, PERGOLA, POND, RAIL, ROOM, STAND, type Bed } from "./layout";

export interface Solid {
  shape: BodyShape;
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  tag?: "soil" | "pond" | "roof";
  bed?: Bed;
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = new THREE.Quaternion();

const STONE = hsl(0.62, 0.08, 0.62);
const STONE_DARK = hsl(0.62, 0.1, 0.45);
const WOOD = hsl(0.07, 0.42, 0.42);
const WOOD_DARK = hsl(0.06, 0.4, 0.3);
const SOIL_C = hsl(0.06, 0.38, 0.2);
const STEEL = hsl(0.62, 0.12, 0.82);
const STEEL_DARK = hsl(0.63, 0.16, 0.5);
const MOSS = hsl(0.3, 0.32, 0.32);
const PANEL = hsl(0.47, 0.25, 0.55);
const TEAL = hsl(0.48, 0.69, 0.22);

export const vaultPoint = (t: number): [number, number] => {
  const a = Math.PI * t;
  return [ROOM.x1 * Math.cos(a), ROOM.wall + (ROOM.ridge - ROOM.wall) * Math.sin(a)];
};
export const VAULT_SEGMENTS = 10;
const vaultY = (x: number) => ROOM.wall + (ROOM.ridge - ROOM.wall) * Math.sin(Math.acos(Math.max(-1, Math.min(1, x / ROOM.x1))));

export function buildHouse(m: Materials) {
  const s = new Shape();
  const glow = new Shape();
  const glass = new Shape();
  const hall = new Shape();
  const hallGlow = new Shape();
  const solids: Solid[] = [];
  const solid = (size: THREE.Vector3, at: THREE.Vector3, extra: Partial<Solid> = {}, q = Q) => solids.push({ shape: box(size.x, size.y, size.z), position: at, quaternion: q.clone(), ...extra });
  const slab = (min: THREE.Vector3, max: THREE.Vector3, extra: Partial<Solid> = {}) => solid(max.clone().sub(min), min.clone().add(max).multiplyScalar(0.5), extra);

  const R = ROOM;
  const C = CORRIDOR;
  const [b0, b1] = C.bend;
  const xa = C.jog - C.half;
  const xb = C.jog + C.half;
  const hallFloor = (x0: number, x1: number, z0: number, z1: number) => {
    hall.box(V(x0, -0.1, z0), V(x1, 0, z1), STEEL_DARK, hsl(0.6, 0.12, 0.34));
    hall.box(V(x0, C.height, z0), V(x1, C.height + 0.1, z1), STEEL);
    slab(V(x0, -0.3, z0), V(x1, 0, z1));
    slab(V(x0, C.height, z0), V(x1, C.height + 0.3, z1));
  };
  const hallWall = (x0: number, x1: number, z0: number, z1: number) => {
    hall.box(V(x0, 0, z0), V(x1, C.height, z1), PANEL);
    slab(V(x0, 0, z0), V(x1, C.height, z1));
  };
  hallFloor(-C.half, C.half, b0, 0.3);
  hallFloor(-C.half, xb, b1, b0);
  hallFloor(xa, xb, -C.length, b1);
  hallWall(-C.half - 0.1, -C.half, b1, 0.3);
  hallWall(C.half, C.half + 0.1, b0, 0.3);
  hallWall(C.half, xb, b0, b0 + 0.1);
  hallWall(-C.half, xa, b1 - 0.1, b1);
  hallWall(xb, xb + 0.1, -C.length, b0);
  hallWall(xa - 0.1, xa, -C.length, b1);
  const rib = (x0: number, x1: number, z: number) => {
    hall.box(V(x0, 0, z - 0.06), V(x0 + 0.06, C.height, z + 0.06), STEEL);
    hall.box(V(x1 - 0.06, 0, z - 0.06), V(x1, C.height, z + 0.06), STEEL);
    hall.box(V(x0, C.height - 0.08, z - 0.06), V(x1, C.height, z + 0.06), STEEL);
    hallGlow.box(V(x0 + 0.02, 0.02, z - 0.5), V(x0 + 0.05, 0.06, z - 0.2), hsl(0.33, 0.7, 0.55));
    hallGlow.box(V(x1 - 0.05, 0.02, z - 0.5), V(x1 - 0.02, 0.06, z - 0.2), hsl(0.33, 0.7, 0.55));
  };
  rib(-C.half, C.half, -1.3);
  for (let z = b1 - 0.9; z > -C.length + 0.4; z -= 1.3) rib(xa, xb, z);
  for (let z = -0.6; z > b0 + 0.2; z -= 0.55) hall.box(V(-0.5, 0, z - 0.04), V(0.5, 0.012, z + 0.04), hsl(0.6, 0.12, 0.42));
  for (let z = b1 - 0.4; z > -C.length + 0.2; z -= 0.55) hall.box(V(xa + 0.2, 0, z - 0.04), V(xb - 0.2, 0.012, z + 0.04), hsl(0.6, 0.12, 0.42));
  const vine = hsl(0.33, 0.45, 0.34);
  for (let i = 0; i < 9; i++) {
    const x = -C.half + 0.3 + (i * 0.47) % (xb + C.half - 0.6);
    const top = V(x, C.height - 0.02, b0 - 0.3 - (i % 3) * 0.55);
    hall.path([top, top.clone().add(V(0.05, -0.35 - (i % 4) * 0.12, 0.04)), top.clone().add(V(-0.03, -0.7 - (i % 3) * 0.2, 0.08))], 0.012, 0.006, 3, vine);
    hall.leaf(top.clone().add(V(0.05, -0.4, 0.04)), V(0.3, -1, 0.2), V(1, 0, 0), 0.12, 0.07, vine.clone().multiplyScalar(1.2));
  }

  const cell = 0.5;
  for (let x = R.x0; x < R.x1 - 1e-6; x += cell) {
    for (let z = R.z0; z < R.z1 - 1e-6; z += cell) {
      const k = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
      const n = k - Math.floor(k);
      const c = n < 0.18 ? MOSS.clone().lerp(STONE, 0.3) : STONE.clone().multiplyScalar(0.9 + 0.16 * n);
      const y = 0.002 * n;
      s.quad(V(x + 0.02, y, z + 0.02), V(x + 0.02, y, z + cell - 0.02), V(x + cell - 0.02, y, z + cell - 0.02), V(x + cell - 0.02, y, z + 0.02), c, 0);
    }
  }
  s.box(V(R.x0, -0.2, R.z0), V(R.x1, -0.005, R.z1), STONE_DARK);
  slab(V(R.x0 - 0.3, -0.4, R.z0 - 0.3), V(R.x1 + 0.3, 0, R.z1 + 0.3));

  const wallT = 0.24;
  const wall = (min: THREE.Vector3, max: THREE.Vector3) => {
    s.box(min, max, hsl(0.08, 0.18, 0.7), hsl(0.08, 0.15, 0.78));
    slab(min, max);
  };
  wall(V(R.x0 - wallT, 0, R.z0 - wallT), V(R.x0, R.wall, R.z1 + wallT));
  wall(V(R.x1, 0, R.z0 - wallT), V(R.x1 + wallT, R.wall, R.z1 + wallT));
  wall(V(R.x0, 0, R.z0 - wallT), V(R.x1, R.wall, R.z0));
  wall(V(R.x0, 0, R.z1), V(xa - 0.1, R.wall, R.z1 + wallT));
  wall(V(xb + 0.1, 0, R.z1), V(R.x1, R.wall, R.z1 + wallT));
  wall(V(xa - 0.1, C.height, R.z1), V(xb + 0.1, R.wall, R.z1 + wallT));
  for (const x of [R.x0 + 0.01, R.x1 - 0.09]) for (let z = R.z0 + 1.2; z < R.z1; z += 2.5) s.box(V(x, 0.4, z - 0.5), V(x + 0.08, 2.2, z + 0.5), hsl(0.08, 0.15, 0.6));

  const segs = VAULT_SEGMENTS;
  const H = HATCH;
  const panel = (x0: number, y0: number, x1: number, y1: number, za: number, zb: number) => glass.quad(V(x0, y0, zb), V(x1, y1, zb), V(x1, y1, za), V(x0, y0, za), new THREE.Color(1, 1, 1), 0);
  const roofSlab = (x0: number, y0: number, x1: number, y1: number, za: number, zb: number) => {
    const mid = V((x0 + x1) / 2, (y0 + y1) / 2, (za + zb) / 2);
    const len = Math.hypot(x1 - x0, y1 - y0);
    const q = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.atan2(y1 - y0, x1 - x0));
    const n = V(-(y1 - y0), x1 - x0, 0).normalize();
    solid(V(len + 0.04, 0.12, zb - za), mid.addScaledVector(n, 0.06), { tag: "roof" }, q);
  };
  for (let i = 0; i < segs; i++) {
    const [x0, y0] = vaultPoint(i / segs);
    const [x1, y1] = vaultPoint((i + 1) / segs);
    for (let z = R.z0; z <= R.z1 + 1e-6; z += 2.5) s.tube(V(x0, y0, z), V(x1, y1, z), 0.06, 0.06, 4, STEEL);
    s.tube(V(x0, y0, R.z0), V(x0, y0, R.z1), 0.04, 0.04, 4, STEEL);
    for (const z of [R.z0, R.z1]) glass.tri(V(0, R.wall, z), V(x0, y0, z), V(x1, y1, z), new THREE.Color(1, 1, 1), 0);
    if (i !== segs / 2 - 1 && i !== segs / 2) {
      panel(x0, y0, x1, y1, R.z0, R.z1);
      roofSlab(x0, y0, x1, y1, R.z0 - 0.25, R.z1 + 0.25);
      continue;
    }
    const outer = Math.abs(x0) > Math.abs(x1) ? [x0, y0] : [x1, y1];
    const sx = Math.sign(outer[0]);
    const u = (Math.abs(outer[0]) - H.half) / Math.abs(outer[0]);
    const cut = [outer[0] - sx * u * Math.abs(outer[0]), outer[1] + (ROOM.ridge - outer[1]) * u];
    panel(x0, y0, x1, y1, H.z1, R.z1);
    roofSlab(x0, y0, x1, y1, H.z1, R.z1 + 0.25);
    panel(outer[0], outer[1], cut[0], cut[1], R.z0, H.z1);
    roofSlab(outer[0], outer[1], cut[0], cut[1], R.z0 - 0.25, H.z1);
  }
  for (const z of [R.z0, R.z1]) {
    const pts: [number, number][] = [];
    for (let i = 0; i <= segs; i++) pts.push(vaultPoint(i / segs));
    const hull = convex([...pts.map(([x, y]) => V(x, y, z - 0.06)), ...pts.map(([x, y]) => V(x, y, z + 0.06))]);
    solids.push({ shape: hull.shape, position: hull.center, quaternion: Q.clone() });
    for (let i = 1; i < segs; i++) {
      const [x, y] = vaultPoint(i / segs);
      s.tube(V(x, R.wall, z), V(x, y, z), 0.035, 0.035, 4, STEEL);
    }
  }
  s.box(V(-H.half - 0.08, ROOM.ridge - 0.25, H.z1 - 0.08), V(H.half + 0.08, ROOM.ridge + 0.1, H.z1), STEEL_DARK);
  for (const x of [-H.half - 0.08, H.half]) s.box(V(x, ROOM.ridge - 0.25, H.z0), V(x + 0.08, ROOM.ridge + 0.1, H.z1), STEEL_DARK);

  const W = CATWALK;
  s.box(V(-W.half, W.deck - 0.1, W.z0), V(W.half, W.deck, W.z1), STEEL_DARK, hsl(0.6, 0.1, 0.4));
  slab(V(-W.half, W.deck - 0.1, W.z0), V(W.half, W.deck, W.z1));
  for (let z = W.z0 + 0.3; z < W.z1; z += 0.5) s.box(V(-W.half + 0.05, W.deck, z - 0.03), V(W.half - 0.05, W.deck + 0.012, z + 0.03), hsl(0.6, 0.1, 0.5));
  for (const sx of [-1, 1]) {
    const x = sx * (W.half + 0.03);
    slab(V(x - 0.03, W.deck, R.z0), V(x + 0.03, W.deck + W.rail, W.z1));
    for (let z = R.z0 + 0.05; z <= W.z1 + 1e-6; z += 1.6) s.tube(V(x, ROOM.ridge, z), V(x, W.deck + W.rail, z), 0.03, 0.03, 4, STEEL);
    for (const y of [0.55, 1.1, W.rail]) s.tube(V(x, W.deck + y, R.z0), V(x, W.deck + y, W.z1), 0.018, 0.018, 4, STEEL);
  }
  slab(V(-W.half, W.deck, W.z1 - 0.06), V(W.half, W.deck + W.rail, W.z1));
  for (const y of [0.55, 1.1, W.rail]) s.tube(V(-W.half, W.deck + y, W.z1), V(W.half, W.deck + y, W.z1), 0.018, 0.018, 4, STEEL);
  for (let y = W.deck + 0.3; y < W.deck + W.rail; y += 0.3) for (let x = -W.half + 0.1; x < W.half; x += 0.3) s.tube(V(x, W.deck, W.z1 - 0.02), V(x, W.deck + W.rail, W.z1 - 0.02), 0.006, 0.006, 3, STEEL);

  s.tube(V(0, RAIL.y, RAIL.z0), V(0, RAIL.y, RAIL.z1), 0.07, 0.07, 6, STEEL_DARK);
  s.box(V(-0.25, RAIL.y + 0.02, RAIL.z1), V(0.25, RAIL.y + 0.07, RAIL.z0), STEEL, hsl(0.6, 0.1, 0.5));
  slab(V(-0.25, RAIL.y - 0.1, RAIL.z1), V(0.25, RAIL.y + 0.07, RAIL.z0 + 0.2));
  s.tube(V(0, RAIL.y, RAIL.z0), V(0, ROOM.ridge, RAIL.z0), 0.05, 0.05, 4, STEEL);
  slab(V(-0.06, RAIL.y, RAIL.z0 - 0.06), V(0.06, ROOM.ridge, RAIL.z0 + 0.06));
  const L = LEDGE;
  s.box(V(-L.half, L.top - 0.12, L.z0), V(L.half, L.top, L.z1), STEEL_DARK, hsl(0.6, 0.1, 0.42));
  slab(V(-L.half, L.top - 0.12, L.z0), V(L.half, L.top, L.z1));
  for (const sx of [-1, 1]) s.tube(V(sx * L.half, L.top - 0.12, L.z1), V(sx * 1.6, L.top - 1.4, R.z0), 0.035, 0.035, 4, STEEL);
  L.crates.forEach(([z0, z1, top], k) => {
    const c = k ? hsl(0.1, 0.35, 0.42) : hsl(0.33, 0.25, 0.38);
    s.box(V(-L.half + 0.05, L.top, z0), V(L.half - 0.05, top, z1), c, c.clone().multiplyScalar(1.15));
    s.box(V(-L.half + 0.04, (L.top + top) / 2 - 0.04, z1), V(L.half - 0.04, (L.top + top) / 2 + 0.04, z1 + 0.01), STEEL);
    slab(V(-L.half + 0.05, L.top, z0), V(L.half - 0.05, top, z1));
  });

  for (const bed of BEDS) {
    const t = 0.1;
    s.box(V(bed.x0, 0, bed.z0), V(bed.x1, bed.top + 0.06, bed.z0 + t), WOOD);
    s.box(V(bed.x0, 0, bed.z1 - t), V(bed.x1, bed.top + 0.06, bed.z1), WOOD);
    s.box(V(bed.x0, 0, bed.z0 + t), V(bed.x0 + t, bed.top + 0.06, bed.z1 - t), WOOD_DARK);
    s.box(V(bed.x1 - t, 0, bed.z0 + t), V(bed.x1, bed.top + 0.06, bed.z1 - t), WOOD_DARK);
    slab(V(bed.x0, 0, bed.z0), V(bed.x1, bed.top, bed.z1), { tag: "soil", bed });
  }

  const ring = (cx: number, cz: number, r: number, h: number, sides: number, color: THREE.Color, inner?: number) => {
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      const ri = inner ?? r - 0.18;
      const o0 = V(cx + Math.cos(a0) * r, 0, cz + Math.sin(a0) * r);
      const o1 = V(cx + Math.cos(a1) * r, 0, cz + Math.sin(a1) * r);
      const i0 = V(cx + Math.cos(a0) * ri, 0, cz + Math.sin(a0) * ri);
      const i1 = V(cx + Math.cos(a1) * ri, 0, cz + Math.sin(a1) * ri);
      const c = color.clone().multiplyScalar(0.9 + 0.12 * ((i * 7) % 3));
      s.quad(o1, o0, o0.clone().setY(h), o1.clone().setY(h), c);
      s.quad(o0.clone().setY(h), i0.clone().setY(h), i1.clone().setY(h), o1.clone().setY(h), c.clone().multiplyScalar(1.1));
      s.quad(i0.clone().setY(h), i0, i1, i1.clone().setY(h), c.clone().multiplyScalar(0.8));
      const mid = (a0 + a1) / 2;
      const rm = (r + ri) / 2;
      solid(V(r - ri, h, 2 * r * Math.sin(Math.PI / sides) + 0.04), V(cx + Math.cos(mid) * rm, h / 2, cz + Math.sin(mid) * rm), {}, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -mid));
    }
  };
  const disc = (cx: number, cz: number, r: number, y: number, sides: number, tag: Solid["tag"]) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      pts.push(V(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r), V(cx + Math.cos(a) * r, 0, cz + Math.sin(a) * r));
    }
    const hull = convex(pts);
    solids.push({ shape: hull.shape, position: hull.center, quaternion: Q.clone(), tag });
  };

  ring(ELDER.x, ELDER.z, ELDER.r, ELDER.top + 0.06, 14, STONE_DARK.clone().lerp(STONE, 0.5));
  for (let i = 0; i < 14; i++) {
    const a0 = (i / 14) * Math.PI * 2;
    const a1 = ((i + 1) / 14) * Math.PI * 2;
    const r = ELDER.r - 0.18;
    s.tri(V(ELDER.x, ELDER.top, ELDER.z), V(ELDER.x + Math.cos(a1) * r, ELDER.top, ELDER.z + Math.sin(a1) * r), V(ELDER.x + Math.cos(a0) * r, ELDER.top, ELDER.z + Math.sin(a0) * r), SOIL_C);
  }
  disc(ELDER.x, ELDER.z, ELDER.r - 0.18, ELDER.top, 14, "soil");

  const rim = 0.42;
  ring(POND.x, POND.z, POND.r, rim, 16, STONE);
  for (let i = 0; i < 16; i++) {
    const a0 = (i / 16) * Math.PI * 2;
    const a1 = ((i + 1) / 16) * Math.PI * 2;
    const r = POND.r - 0.18;
    s.tri(V(POND.x, 0.04, POND.z), V(POND.x + Math.cos(a1) * r, 0.04, POND.z + Math.sin(a1) * r), V(POND.x + Math.cos(a0) * r, 0.04, POND.z + Math.sin(a0) * r), hsl(0.5, 0.35, 0.22));
  }
  disc(POND.x, POND.z, POND.r - 0.18, 0.04, 16, "pond");
  const water = new THREE.Mesh(new THREE.CircleGeometry(POND.r - 0.19, 16).rotateX(-Math.PI / 2).translate(POND.x, POND.level + 0.1, POND.z), m.water);

  const P = PERGOLA;
  const post = 0.07;
  for (const [x, z] of [[P.x0, P.z0], [P.x0, P.z1], [P.x1, P.z0], [P.x1, P.z1]] as const) {
    s.box(V(x - post, 0, z - post), V(x + post, P.top, z + post), WOOD_DARK);
    slab(V(x - post, 0, z - post), V(x + post, P.top, z + post));
  }
  for (const x of [P.x0, P.x1]) s.box(V(x - 0.06, P.top - 0.16, P.z0), V(x + 0.06, P.top, P.z1), WOOD);
  for (let z = P.z0 + 0.15; z < P.z1; z += 0.42) s.box(V(P.x0 - 0.2, P.top, z - 0.07), V(P.x1 + 0.2, P.top + 0.07, z + 0.07), WOOD);
  slab(V(P.x0 - 0.2, P.top - 0.02, P.z0), V(P.x1 + 0.2, P.top + 0.07, P.z1));

  const [nx, ny, nz] = NEST;
  const straw = hsl(0.11, 0.45, 0.52);
  for (let k = 0; k < 22; k++) {
    const a = k * 0.83;
    const r0 = 0.2 + (k % 3) * 0.03;
    const y = ny + 0.02 + (k % 4) * 0.025;
    s.tube(V(nx + Math.cos(a) * r0, y, nz + Math.sin(a) * r0), V(nx + Math.cos(a + 1.3) * r0, y + 0.03, nz + Math.sin(a + 1.3) * r0), 0.014, 0.012, 3, straw.clone().multiplyScalar(0.8 + (k % 5) * 0.08));
  }
  s.ico(V(nx, ny + 0.04, nz), 0.17, straw.clone().multiplyScalar(0.6), 0.25, 0, 1);
  for (const [dx, dz, c] of [[0.05, 0.02, 0.6], [-0.06, 0.04, 0.12], [0.0, -0.07, 0.92]] as const) s.ico(V(nx + dx, ny + 0.1, nz + dz), 0.045, hsl(c, 0.55, 0.62), 1.25);

  const St = STAND;
  for (let k = 0; k < St.steps; k++) {
    const top = (k + 1) * St.rise;
    const z1 = St.z0 - k * St.depth;
    const z0 = z1 - St.depth;
    const jag = ((k * 37) % 5) * 0.04;
    const x0 = St.x - St.width / 2 + jag;
    const x1 = St.x + St.width / 2 - 0.02;
    const c = k % 2 ? WOOD : hsl(0.05, 0.45, 0.45);
    s.box(V(x0, top - 0.32, z0), V(x1, top, z1), c, c.clone().multiplyScalar(1.12));
    s.box(V(x0, 0, z0 + 0.02), V(x0 + 0.05, top - 0.32, z0 + 0.07), WOOD_DARK);
    slab(V(x0, 0, z0), V(x1, top, z1));
    if (k % 2 === 0) {
      const px = x0 + 0.25 + ((k * 13) % 3) * 0.15;
      const pz = (z0 + z1) / 2;
      s.tube(V(px, top, pz), V(px, top + 0.18, pz), 0.08, 0.1, 7, hsl(0.04, 0.55, 0.5), true);
      s.ico(V(px, top + 0.24, pz), 0.1, hsl(0.32, 0.45, 0.38), 0.8);
    }
  }

  const hanging = HANGING.map((p) => V(...p));
  for (const h of hanging) {
    s.box(V(h.x - 0.5, h.y - 0.24, h.z - 0.5), V(h.x + 0.5, h.y, h.z + 0.5), WOOD, SOIL_C);
    for (const [dx, dz] of [[-0.47, -0.47], [0.47, -0.47], [-0.47, 0.47], [0.47, 0.47]]) s.tube(V(h.x + dx, h.y, h.z + dz), V(h.x + dx, vaultY(h.x + dx), h.z + dz), 0.008, 0.008, 3, STEEL_DARK);
    s.ico(V(h.x + 0.1, h.y + 0.12, h.z), 0.2, hsl(0.34, 0.45, 0.34), 0.7, 0, 1);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.3;
      s.path([V(h.x + Math.cos(a) * 0.35, h.y - 0.05, h.z + Math.sin(a) * 0.35), V(h.x + Math.cos(a) * 0.45, h.y - 0.4 - i * 0.05, h.z + Math.sin(a) * 0.45), V(h.x + Math.cos(a) * 0.42, h.y - 0.75 - i * 0.08, h.z + Math.sin(a) * 0.42)], 0.012, 0.006, 3, hsl(0.33, 0.45, 0.32));
    }
    slab(V(h.x - 0.5, h.y - 0.24, h.z - 0.5), V(h.x + 0.5, h.y, h.z + 0.5));
  }

  const mesh = new THREE.Mesh(s.geometry(), m.solid);
  const lit = new THREE.Mesh(glow.geometry(), m.glow);
  const pane = new THREE.Mesh(glass.geometry(), m.glass);
  pane.renderOrder = 2;
  const hallMeshes = [new THREE.Mesh(hall.geometry(), m.solid), new THREE.Mesh(hallGlow.geometry(), m.glow)];
  return { meshes: [mesh, lit, pane, water], hall: hallMeshes, solids, water, hanging };
}

export function buildDoor() {
  const s = new Shape();
  const W = DOOR.width;
  const H = DOOR.height;
  s.box(V(0, 0.01, -0.03), V(W, H - 0.01, 0.03), TEAL, TEAL);
  for (const y of [0.35, H - 0.35]) s.box(V(0.08, y - 0.04, 0.03), V(W - 0.08, y + 0.04, 0.05), hsl(0.48, 0.5, 0.3));
  s.box(V(W - 0.18, 1.0, 0.03), V(W - 0.1, 1.15, 0.1), hsl(0.13, 1, 0.62));
  s.box(V(W - 0.18, 1.0, -0.1), V(W - 0.1, 1.15, -0.03), hsl(0.13, 1, 0.62));
  const leaf = new Shape();
  const c = V(W / 2, 1.45, 0.031);
  for (let i = 0; i < 5; i++) {
    const a = -0.9 + i * 0.45;
    leaf.leaf(c.clone().setY(1.2), V(Math.sin(a), Math.cos(a), 0), V(0, 0, 1), 0.32 - Math.abs(i - 2) * 0.06, 0.12, hsl(0.32, 0.75, 0.55), 0);
  }
  leaf.tube(V(W / 2, 1.0, 0.032), V(W / 2, 1.22, 0.032), 0.012, 0.012, 3, hsl(0.32, 0.75, 0.55));
  return { solid: s, glow: leaf };
}

export function buildLamp() {
  const s = new Shape();
  s.box(V(-0.4, -0.3, -0.5), V(0.4, 0.05, 0.5), STEEL_DARK, STEEL);
  s.box(V(-0.12, 0.05, -0.12), V(0.12, 0.2, 0.12), STEEL);
  const bulb = new Shape();
  bulb.box(V(-0.34, -0.34, -0.44), V(0.34, -0.3, 0.44), new THREE.Color(1, 1, 1));
  return { solid: s, glow: bulb };
}
