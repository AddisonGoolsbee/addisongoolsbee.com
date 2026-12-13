import { BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { apply, identity, mul, rotation, type M3, type P3 } from "../../../engine/hyper/lorentz";
import { boost, expPoint, invert } from "../../../engine/hyper/sphere";
import type { CubeTiling } from "../../../engine/hyper/cube";
import type { Wall } from "../../../engine/hyper/space";
import { turn, type Cell } from "../../../engine/hyper/tiling";
import { finish } from "../build";
import { HALL, MS, ORB, POST_S, RAMP, RS } from "./layout";

export const DOOR_FRAME = mul(boost(-HALL.pole / RS, 0), rotation(-Math.PI / 2));

export interface SphereItem {
  name: string;
  m: M3;
}

export interface SpherePlan {
  walls: Map<Cell, Wall[]>;
  items: Map<Cell, SphereItem[]>;
  geometries: Map<string, BufferGeometry>;
  belt: Cell[];
  corner: Cell[];
  far: Cell;
  deck: { cell: Cell; local: M3; y: number };
}

const TAU = 2 * Math.PI;
const SPAN = RAMP.platform / RS;
const gnomonic = (p: P3): [number, number] => [(p[0] / p[2]) * RS, (p[1] / p[2]) * RS];

export const equator = (psi: number, off = 0): P3 => {
  const c = Math.cos(off / RS);
  const s = Math.sin(off / RS);
  return [c * Math.cos(psi), c * Math.sin(psi), s];
};

export const rampHeight = (psi: number) => {
  const t = ((psi % TAU) + TAU) % TAU;
  return t > TAU - SPAN ? RAMP.top : (RAMP.top * t) / (TAU - SPAN);
};

const door = (u: number, v: number) => apply(DOOR_FRAME, expPoint(u / RS, v / RS));

function bendInto(g: BufferGeometry, place: (x: number, z: number) => P3, inv: M3) {
  const pos = g.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const [gx, gz] = gnomonic(apply(inv, place(pos.getX(i), pos.getZ(i))));
    pos.setXYZ(i, gx, pos.getY(i), gz);
  }
  return g;
}

const block = (u0: number, u1: number, v0: number, v1: number, y0: number, y1: number) => {
  const g = new BoxGeometry(u1 - u0, y1 - y0, v1 - v0, Math.max(1, Math.ceil((u1 - u0) / 0.35)), 1, Math.max(1, Math.ceil((v1 - v0) / 0.35)));
  g.translate((u0 + u1) / 2, (y0 + y1) / 2, (v0 + v1) / 2);
  return g.toNonIndexed();
};

type Box = [number, number, number, number, number, number];

const { leg, wide, turn: bend, out, back, recess, wall } = HALL;
const DOORW = 0.55;
export const HALL_BOXES: Box[] = [
  [-out, -wide, 0, leg + 0.22, 0, wall],
  [wide, out, 0, leg - bend, 0, wall],
  [-wide, out, leg, leg + 0.22, 0, wall],
  [-out, -DOORW, -back, 0, 0, wall],
  [DOORW, out, -back, 0, 0, wall],
  [-DOORW, DOORW, -back, -recess, 0, wall],
  [-DOORW, DOORW, -recess, 0, 2.3, wall],
];

function hallGeometry() {
  const inv = identity();
  const low: BufferGeometry[] = [];
  const high: BufferGeometry[] = [];
  for (const [u0, u1, v0, v1, y0, y1] of HALL_BOXES) {
    if (y0 < 0.9) low.push(bendInto(block(u0, u1, v0, v1, y0, Math.min(0.9, y1)), door, inv));
    if (y1 > 0.9) high.push(bendInto(block(u0, u1, v0, v1, Math.max(0.9, y0), y1), door, inv));
  }
  return mergeGeometries([finish(low, "plum-deep", 0.05), finish(high, "paper", 0.04)])!;
}

function ribbon(sections: { l: [number, number]; r: [number, number]; top: number; bottom: number }[]) {
  const out: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => out.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i + 1 < sections.length; i++) {
    const s = sections[i];
    const n = sections[i + 1];
    const lt = [s.l[0], s.top, s.l[1]];
    const rt = [s.r[0], s.top, s.r[1]];
    const lb = [s.l[0], s.bottom, s.l[1]];
    const rb = [s.r[0], s.bottom, s.r[1]];
    const nlt = [n.l[0], n.top, n.l[1]];
    const nrt = [n.r[0], n.top, n.r[1]];
    const nlb = [n.l[0], n.bottom, n.l[1]];
    const nrb = [n.r[0], n.bottom, n.r[1]];
    quad(lt, nlt, nrt, rt);
    quad(lb, rb, nrb, nlb);
    quad(lb, nlb, nlt, lt);
    quad(rb, rt, nrt, nrb);
  }
  for (const [s, flip] of [
    [sections[0], false],
    [sections[sections.length - 1], true],
  ] as const) {
    const lt = [s.l[0], s.top, s.l[1]];
    const rt = [s.r[0], s.top, s.r[1]];
    const lb = [s.l[0], s.bottom, s.l[1]];
    const rb = [s.r[0], s.bottom, s.r[1]];
    if (flip) quad(lb, lt, rt, rb);
    else quad(lb, rb, rt, lt);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(out, 3));
  return g;
}

export function makeSpherePlan(tiling: CubeTiling): SpherePlan {
  const root = tiling.root;
  const frame = (c: Cell) => tiling.frames.get(c)!;
  const local = (c: Cell, p: P3) => gnomonic(apply(invert(frame(c)), p));
  const cells = [...tiling.cells.values()];
  const belt = [0, 1, 2, 3].map((e) => tiling.step(root, e).cell);
  const far = cells.find((c) => c !== root && !belt.includes(c))!;
  const walls = new Map<Cell, Wall[]>(cells.map((c) => [c, []]));
  const items = new Map<Cell, SphereItem[]>(cells.map((c) => [c, []]));
  const geometries = new Map<string, BufferGeometry>();
  const addWall = (c: Cell, a: P3, b: P3, thick: number, y0: number, y1: number) => walls.get(c)!.push({ a: local(c, a), b: local(c, b), thick, y0, y1 });

  for (const c of cells) {
    for (let e = 0; e < 4; e++) {
      const r = turn(e);
      const corner = apply(r, [MS, MS, 0]);
      const inner = apply(r, [MS - POST_S.radius, MS - POST_S.radius, 0]);
      walls.get(c)!.push({ a: [inner[0], inner[1]], b: [corner[0], corner[1]], thick: POST_S.radius * 2, y0: 0, y1: POST_S.height });
    }
  }

  for (const [u0, u1, v0, v1, y0, y1] of HALL_BOXES) {
    const along = u1 - u0 >= v1 - v0;
    const a = along ? door(u0, (v0 + v1) / 2) : door((u0 + u1) / 2, v0);
    const b = along ? door(u1, (v0 + v1) / 2) : door((u0 + u1) / 2, v1);
    addWall(root, a, b, along ? v1 - v0 : u1 - u0, y0, y1);
  }
  items.get(root)!.push({ name: "hall", m: identity() });
  geometries.set("hall", hallGeometry());

  const step = 0.42 / RS;
  belt.forEach((c, e) => {
    const mid = (e * Math.PI) / 2;
    const ranges: [number, number][] = e === 0 ? [[mid - Math.PI / 4, mid - SPAN], [mid, mid + Math.PI / 4]] : [[mid - Math.PI / 4, mid + Math.PI / 4]];
    const parts: BufferGeometry[] = [];
    const stilts: BufferGeometry[] = [];
    for (const [p0, p1] of ranges) {
      const n = Math.max(2, Math.ceil((p1 - p0) / step));
      const sections = [];
      for (let i = 0; i <= n; i++) {
        const psi = p0 + ((p1 - p0) * i) / n;
        const h = rampHeight(psi);
        sections.push({ l: local(c, equator(psi, RAMP.half)), r: local(c, equator(psi, -RAMP.half)), top: h, bottom: Math.max(0.01, h - RAMP.thick) });
        if (i < n) {
          const q = psi + (p1 - p0) / n;
          const hm = rampHeight((psi + q) / 2);
          addWall(c, equator(psi), equator(q), RAMP.half * 2, Math.max(0, hm - RAMP.thick), hm);
        }
      }
      parts.push(ribbon(sections));
      for (let psi = p0 + step * 2; psi < p1 - step; psi += step * 5) {
        const h = rampHeight(psi) - RAMP.thick;
        if (h < 0.5) continue;
        for (const side of [-1, 1]) stilts.push(stilt(c, local, equator(psi, side * (RAMP.half - 0.12)), h));
      }
    }
    if (e === 0) {
      const sections = [];
      for (let i = 0; i <= 6; i++) {
        const psi = -SPAN + (2 * SPAN * i) / 6;
        sections.push({ l: local(c, equator(psi, RAMP.deck)), r: local(c, equator(psi, -RAMP.deck)), top: RAMP.top, bottom: RAMP.top - RAMP.thick });
      }
      parts.push(ribbon(sections));
      addWall(c, equator(-SPAN), equator(SPAN), RAMP.deck * 2, RAMP.top - RAMP.thick, RAMP.top);
      for (const psi of [-SPAN * 0.8, SPAN * 0.8])
        for (const side of [-1, 1]) {
          const at = equator(psi, side * (RAMP.deck - 0.12));
          stilts.push(stilt(c, local, at, RAMP.top - RAMP.thick));
          addWall(c, at, equator(psi + 0.02 / RS, side * (RAMP.deck - 0.12)), 0.16, 0, RAMP.top - RAMP.thick);
        }
    }
    const name = `ramp-${c.key}`;
    geometries.set(name, finishRamp(parts, stilts));
    items.get(c)!.push({ name, m: identity() });
  });

  items.get(far)!.push({ name: "orb-plinth", m: identity() }, { name: "orb", m: identity() });
  walls.get(far)!.push({ a: [-ORB.column, 0], b: [ORB.column, 0], thick: ORB.column * 2, y0: 0, y1: ORB.plinth });

  return { walls, items, geometries, belt, corner: [root, belt[0], belt[1]], far, deck: { cell: belt[0], local: identity(), y: RAMP.top } };
}

function stilt(c: Cell, local: (c: Cell, p: P3) => [number, number], at: P3, top: number) {
  const [x, z] = local(c, at);
  const g = new CylinderGeometry(RAMP.stilt, RAMP.stilt * 1.3, top, 5, 1);
  g.translate(x, top / 2, z);
  g.deleteAttribute("uv");
  return g;
}

function finishRamp(parts: BufferGeometry[], stilts: BufferGeometry[]) {
  const top = finish(parts, "paper", 0.05);
  return stilts.length ? mergeGeometries([top, finish(stilts, "plum-deep", 0.04)])! : top;
}
