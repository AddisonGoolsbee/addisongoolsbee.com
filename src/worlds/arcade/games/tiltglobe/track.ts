import { add, cross, dist, dot, madd, norm, rot, scale, sub, type V } from "./vec";

export const BALL = 0.3;
export const ROD = 0.05;
const STEP = 0.25;
const CELL = 1;
const PAD = BALL + 0.35;

export type Kind = "gutter" | "flat" | "beam" | "rods" | "cage" | "air" | "saw" | "bowl";
export interface Prof {
  kind: Kind;
  width: number;
  guard?: boolean;
  high?: boolean;
}

export const gutter = (width = 1.4, high = false): Prof => ({ kind: "gutter", width, high });
export const flat = (width = 1.2): Prof => ({ kind: "flat", width });
export const beam = (width = 0.7): Prof => ({ kind: "beam", width });
export const rods = (guard = true): Prof => ({ kind: "rods", width: guard ? 0.84 : 0.47, guard });
export const cage = (): Prof => ({ kind: "cage", width: 0.84 });
const AIR: Prof = { kind: "air", width: 0 };

export interface Node {
  p: V;
  t: V;
  h: V;
  u: V;
  n: V;
  r: V;
  s: number;
  prof: Prof;
  sec: number;
  jump: boolean;
  saw?: number;
}

export interface Gate {
  k: number;
  node: number;
  p: V;
  floor: V;
  n: V;
  r: V;
}

export interface Saw {
  pivot: V;
  h: V;
  u: V;
  r: V;
  len: number;
  width: number;
  max: number;
  node0: number;
  node1: number;
}

export interface Finish {
  rim: V;
  bottom: V;
  u: V;
  h: V;
  radius: number;
  depth: number;
  node: number;
}

export interface Surface {
  a: V[];
  b: V[];
  na: V;
  nb: V;
  sec: number;
  kind: Kind;
  capA: boolean;
  capB: boolean;
}

export interface RodLine {
  pts: V[];
  secs: number[];
  r: number;
  slot: string;
}

export interface Track {
  id: string;
  name: string;
  radius: number;
  vcap: number;
  nodes: Node[];
  gates: Gate[];
  saws: Saw[];
  finish: Finish;
  surfaces: Surface[];
  rodLines: RodLine[];
  bowl: { pts: V[][]; lip: boolean[] };
  tris: Float64Array;
  bounds: Float64Array;
  caps: Float64Array;
  grid: Map<number, { t: number[]; c: number[] }>;
  sections: number;
}

const smooth = (f: number) => f * f * (3 - 2 * f);
const dsmooth = (f: number) => 6 * f * (1 - f);

export function section(prof: Prof): { surface: [number, number][]; rods: { at: [number, number]; r: number; slot: string }[] } {
  const w = prof.width;
  switch (prof.kind) {
    case "gutter": {
      const surface: [number, number][] = [];
      for (let i = 0; i <= 8; i++) {
        const x = -w / 2 + (w * i) / 8;
        surface.push([x, 0.3 * Math.abs((2 * x) / w) ** 3]);
      }
      const rails = [-1, 1].map((s) => ({ at: [s * (w / 2 + 0.02), 0.36] as [number, number], r: 0.055, slot: s < 0 ? "rail-l" : "rail-r" }));
      if (prof.high) rails.push(...[-1, 1].map((s) => ({ at: [s * (w / 2 + 0.05), 0.64] as [number, number], r: 0.055, slot: s < 0 ? "rail-hl" : "rail-hr" })));
      return { surface, rods: rails };
    }
    case "flat":
      return {
        surface: [
          [-w / 2, 0],
          [0, 0],
          [w / 2, 0],
        ],
        rods: [-1, 1].map((s) => ({ at: [s * (w / 2), 0.08] as [number, number], r: 0.05, slot: s < 0 ? "lip-l" : "lip-r" })),
      };
    case "beam":
      return {
        surface: [
          [-w / 2, 0],
          [w / 2, 0],
        ],
        rods: [-1, 1].map((s) => ({ at: [s * (w / 2), -0.03] as [number, number], r: 0.03, slot: s < 0 ? "edge-l" : "edge-r" })),
      };
    case "rods":
    case "cage": {
      const angles = prof.kind === "cage" ? [-150, -90, -30, 30, 90, 150] : prof.guard ? [-90, -30, 30, 90] : [-30, 30];
      return {
        surface: [],
        rods: angles.map((a) => ({ at: [0.37 * Math.sin((a * Math.PI) / 180), 0.32 - 0.37 * Math.cos((a * Math.PI) / 180)] as [number, number], r: ROD, slot: `rod${a}` })),
      };
    }
    default:
      return { surface: [], rods: [] };
  }
}

export class Builder {
  nodes: Node[] = [];
  gates: Gate[] = [];
  saws: Saw[] = [];
  finishAt: Finish | null = null;
  p: V;
  h: V;
  u: V;
  s = 0;
  prof: Prof = gutter();
  sec = 0;
  fresh = true;

  constructor(p: V, h: V, u: V = [0, 1, 0]) {
    this.p = p;
    this.h = norm(h);
    this.u = norm(u);
  }

  use(prof: Prof) {
    this.prof = prof;
    return this;
  }

  private emit(p: V, t: V, prof = this.prof, saw?: number) {
    const last = this.nodes.at(-1);
    if (last) this.s += dist(last.p, p);
    const tt = norm(t);
    const n = norm(madd(this.u, tt, -dot(this.u, tt)));
    const r = norm(cross(tt, n));
    this.nodes.push({ p, t: tt, h: this.h, u: this.u, n, r, s: this.s, prof, sec: this.sec, jump: this.fresh, saw });
    this.fresh = false;
  }

  private begin(t: V) {
    if (this.fresh) this.emit(this.p, t);
  }

  line(length: number, drop = 0, ease = true) {
    const n = Math.max(1, Math.ceil(length / STEP));
    const p0 = this.p;
    const h = this.h;
    const u = this.u;
    this.begin(norm(madd(scale(h, length), u, ease ? 0 : -drop)));
    for (let i = 1; i <= n; i++) {
      const f = i / n;
      const e = ease ? smooth(f) : f;
      const de = ease ? dsmooth(f) : 1;
      this.emit(madd(madd(p0, h, length * f), u, -drop * e), madd(scale(h, length), u, -drop * de));
    }
    this.p = this.nodes.at(-1)!.p;
    return this;
  }

  arc(angle: number, radius: number, drop = 0, ease = true) {
    const sign = Math.sign(angle);
    const u = this.u;
    const h0 = this.h;
    const p0 = this.p;
    const left = cross(u, h0);
    const c = madd(p0, left, radius * sign);
    const length = Math.abs(angle) * radius;
    const n = Math.max(2, Math.ceil(length / STEP));
    this.begin(norm(madd(scale(h0, length), u, ease ? 0 : -drop)));
    for (let i = 1; i <= n; i++) {
      const f = i / n;
      const e = ease ? smooth(f) : f;
      const de = ease ? dsmooth(f) : 1;
      const th = angle * f;
      const p = madd(add(c, rot(sub(p0, c), u, th)), u, -drop * e);
      this.h = norm(rot(h0, u, th));
      this.emit(p, madd(scale(this.h, length), u, -drop * de));
    }
    this.p = this.nodes.at(-1)!.p;
    return this;
  }

  cup(length = 2.4, depth = 0.12, gate = true) {
    const n = Math.max(2, Math.ceil(length / STEP / 2) * 2);
    const p0 = this.p;
    const h = this.h;
    const u = this.u;
    this.begin(h);
    for (let i = 1; i <= n; i++) {
      const f = i / n;
      const y = (-depth * (1 - Math.cos(2 * Math.PI * f))) / 2;
      const dy = -depth * Math.PI * Math.sin(2 * Math.PI * f);
      this.emit(madd(madd(p0, h, length * f), u, y), madd(scale(h, length), u, dy));
      if (gate && i === n / 2) this.gate();
    }
    this.p = this.nodes.at(-1)!.p;
    return this;
  }

  gate() {
    const i = this.nodes.length - 1;
    const node = this.nodes[i];
    this.gates.push({ k: this.gates.length, node: i, p: madd(node.p, node.n, BALL + 0.02), floor: node.p, n: node.n, r: node.r });
    this.sec++;
    node.sec = this.sec;
    return this;
  }

  drop(down: number, back = 0.5) {
    const p0 = this.p;
    const n = Math.max(2, Math.ceil(down / STEP));
    for (let i = 1; i <= n; i++) this.emit(madd(p0, this.u, (-down * i) / n), scale(this.u, -1), AIR);
    this.p = madd(madd(p0, this.u, -down), this.h, -back);
    this.fresh = true;
    return this;
  }

  flip(radius: number, shift = 0) {
    const u0 = this.u;
    const h0 = this.h;
    const p0 = this.p;
    const r0 = cross(h0, u0);
    const c = madd(p0, u0, radius);
    const length = Math.PI * radius;
    const n = Math.max(4, Math.ceil(length / STEP));
    const prof = this.prof;
    this.prof = cage();
    this.begin(h0);
    for (let i = 1; i <= n; i++) {
      const f = i / n;
      const th = Math.PI * f;
      const p = madd(madd(madd(c, u0, -radius * Math.cos(th)), h0, radius * Math.sin(th)), r0, shift * smooth(f));
      const t = madd(madd(scale(u0, radius * Math.PI * Math.sin(th)), h0, radius * Math.PI * Math.cos(th)), r0, shift * dsmooth(f));
      this.u = norm(madd(scale(u0, Math.cos(th)), h0, -Math.sin(th)));
      this.h = norm(madd(scale(h0, Math.cos(th)), u0, Math.sin(th)));
      this.emit(p, t);
    }
    this.u = scale(u0, -1);
    this.h = scale(h0, -1);
    this.p = this.nodes.at(-1)!.p;
    this.prof = prof;
    return this;
  }

  saw(length = 3, width = 1.2, max = 0.17) {
    const gap = 0.05;
    const p0 = this.p;
    const h = this.h;
    const u = this.u;
    const r = cross(h, u);
    const pivot = madd(madd(p0, h, gap + length / 2), u, (length / 2) * Math.sin(max));
    const id = this.saws.length;
    const node0 = this.nodes.length;
    this.fresh = true;
    const n = Math.max(2, Math.ceil(length / STEP));
    for (let i = 0; i <= n; i++) this.emit(madd(pivot, h, -length / 2 + (length * i) / n), h, { kind: "saw", width }, id);
    this.saws.push({ pivot, h, u, r, len: length, width, max, node0, node1: this.nodes.length - 1 });
    this.p = madd(p0, h, length + 2 * gap);
    this.fresh = true;
    return this;
  }

  finish(radius = 1.05, depth = 0.5) {
    this.begin(this.h);
    const rim = madd(this.p, this.h, radius);
    const bottom = madd(rim, this.u, -depth);
    const n = 6;
    const p0 = this.p;
    for (let i = 1; i <= n; i++) {
      const f = i / n;
      const x = radius * (1 - f);
      this.emit(madd(madd(p0, this.h, radius * f), this.u, -depth * (1 - (x / radius) ** 2)), this.h, { kind: "bowl", width: radius * 2 });
    }
    this.sec++;
    this.finishAt = { rim, bottom, u: this.u, h: this.h, radius, depth, node: this.nodes.length - 1 };
    return this;
  }
}

function key(ix: number, iy: number, iz: number) {
  return ((ix + 512) * 1024 + (iy + 512)) * 1024 + (iz + 512);
}

function insert(grid: Track["grid"], lo: V, hi: V, kind: "t" | "c", index: number) {
  for (let ix = Math.floor((lo[0] - PAD) / CELL); ix <= Math.floor((hi[0] + PAD) / CELL); ix++)
    for (let iy = Math.floor((lo[1] - PAD) / CELL); iy <= Math.floor((hi[1] + PAD) / CELL); iy++)
      for (let iz = Math.floor((lo[2] - PAD) / CELL); iz <= Math.floor((hi[2] + PAD) / CELL); iz++) {
        const k = key(ix, iy, iz);
        let cell = grid.get(k);
        if (!cell) grid.set(k, (cell = { t: [], c: [] }));
        cell[kind].push(index);
      }
}

export function cellAt(track: Track, p: V) {
  return track.grid.get(key(Math.floor(p[0] / CELL), Math.floor(p[1] / CELL), Math.floor(p[2] / CELL)));
}

const at = (node: Node, x: number, y: number): V => madd(madd(node.p, node.r, x), node.n, y);

export function build(b: Builder, id: string, name: string, radius: number, vcap: number): Track {
  const nodes = b.nodes;
  const finish = b.finishAt;
  if (!finish) throw new Error(`track ${id} has no finish`);
  const surfaces: Surface[] = [];
  const rodLines: RodLine[] = [];
  const open = new Map<string, RodLine>();
  let prevKind: Kind | null = null;
  for (let i = 1; i < nodes.length; i++) {
    const a = nodes[i - 1];
    const c = nodes[i];
    const prof = c.prof;
    if (c.jump || prof.kind === "air" || prof.kind === "saw" || prof.kind === "bowl") {
      open.clear();
      if (surfaces.length) surfaces[surfaces.length - 1].capB = true;
      prevKind = null;
      continue;
    }
    const sec = section(prof);
    const same = prevKind === prof.kind && nodes[i - 1].prof.width === prof.width;
    if (sec.surface.length) {
      if (!same && surfaces.length) surfaces[surfaces.length - 1].capB = true;
      surfaces.push({
        a: sec.surface.map(([x, y]) => at(a, x, y)),
        b: sec.surface.map(([x, y]) => at(c, x, y)),
        na: a.n,
        nb: c.n,
        sec: c.sec,
        kind: prof.kind,
        capA: !same,
        capB: false,
      });
    }
    const seen = new Set<string>();
    for (const rod of sec.rods) {
      const slot = `${prof.kind}:${rod.slot}`;
      seen.add(slot);
      let line = same ? open.get(slot) : undefined;
      if (!line) {
        line = { pts: [at(a, ...rod.at)], secs: [c.sec], r: rod.r, slot };
        rodLines.push(line);
        open.set(slot, line);
      }
      line.pts.push(at(c, ...rod.at));
      line.secs.push(c.sec);
    }
    for (const k of [...open.keys()]) if (!seen.has(k)) open.delete(k);
    prevKind = prof.kind;
  }
  if (surfaces.length) surfaces[surfaces.length - 1].capB = true;

  const bowl = bowlMesh(finish);

  const tris: number[] = [];
  const caps: number[] = [];
  const pushTri = (p: V, q: V, s: V) => tris.push(...p, ...q, ...s);
  for (const sf of surfaces)
    for (let k = 0; k + 1 < sf.a.length; k++) {
      pushTri(sf.a[k], sf.a[k + 1], sf.b[k + 1]);
      pushTri(sf.a[k], sf.b[k + 1], sf.b[k]);
    }
  for (let ring = 0; ring + 1 < bowl.pts.length; ring++)
    for (let k = 0; k < bowl.pts[ring].length; k++) {
      const k1 = (k + 1) % bowl.pts[ring].length;
      if (ring === bowl.pts.length - 2 && !bowl.lip[k] && !bowl.lip[k1]) continue;
      if (ring > 0) pushTri(bowl.pts[ring][k], bowl.pts[ring][k1], bowl.pts[ring + 1][k1]);
      pushTri(bowl.pts[ring][k], bowl.pts[ring + 1][k1], bowl.pts[ring + 1][k]);
    }
  for (const line of rodLines) for (let k = 0; k + 1 < line.pts.length; k++) caps.push(...line.pts[k], ...line.pts[k + 1], line.r);

  const tf = new Float64Array(tris);
  const cf = new Float64Array(caps);
  const grid: Track["grid"] = new Map();
  const bounds = new Float64Array((tf.length / 9) * 4);
  for (let i = 0; i < tf.length / 9; i++) {
    const o = i * 9;
    const c: V = [(tf[o] + tf[o + 3] + tf[o + 6]) / 3, (tf[o + 1] + tf[o + 4] + tf[o + 7]) / 3, (tf[o + 2] + tf[o + 5] + tf[o + 8]) / 3];
    bounds.set([...c, Math.max(dist(c, [tf[o], tf[o + 1], tf[o + 2]]), dist(c, [tf[o + 3], tf[o + 4], tf[o + 5]]), dist(c, [tf[o + 6], tf[o + 7], tf[o + 8]]))], i * 4);
    const lo: V = [Math.min(tf[o], tf[o + 3], tf[o + 6]), Math.min(tf[o + 1], tf[o + 4], tf[o + 7]), Math.min(tf[o + 2], tf[o + 5], tf[o + 8])];
    const hi: V = [Math.max(tf[o], tf[o + 3], tf[o + 6]), Math.max(tf[o + 1], tf[o + 4], tf[o + 7]), Math.max(tf[o + 2], tf[o + 5], tf[o + 8])];
    insert(grid, lo, hi, "t", i);
  }
  for (let i = 0; i < cf.length / 7; i++) {
    const o = i * 7;
    const rr = cf[o + 6];
    const lo: V = [Math.min(cf[o], cf[o + 3]) - rr, Math.min(cf[o + 1], cf[o + 4]) - rr, Math.min(cf[o + 2], cf[o + 5]) - rr];
    const hi: V = [Math.max(cf[o], cf[o + 3]) + rr, Math.max(cf[o + 1], cf[o + 4]) + rr, Math.max(cf[o + 2], cf[o + 5]) + rr];
    insert(grid, lo, hi, "c", i);
  }
  return { id, name, radius, vcap, nodes, gates: b.gates, saws: b.saws, finish, surfaces, rodLines, bowl, tris: tf, bounds, caps: cf, grid, sections: b.sec + 1 };
}

const ENTRY = 0.62;

function bowlMesh(f: Finish) {
  const side = cross(f.h, f.u);
  const sectors = 20;
  const rings = 6;
  const pts: V[][] = [];
  const lip: boolean[] = [];
  for (let k = 0; k < sectors; k++) {
    const a = (k / sectors) * Math.PI * 2;
    lip.push(Math.abs(Math.atan2(Math.sin(a), -Math.cos(a))) > ENTRY);
  }
  for (let ring = 0; ring <= rings + 1; ring++) {
    const row: V[] = [];
    for (let k = 0; k < sectors; k++) {
      const a = (k / sectors) * Math.PI * 2;
      const dir = add(scale(f.h, Math.cos(a)), scale(side, Math.sin(a)));
      const rho = ring <= rings ? (f.radius * ring) / rings : f.radius + 0.1;
      const y = ring <= rings ? -f.depth * (1 - (rho / f.radius) ** 2) : 0.32;
      row.push(madd(madd(f.rim, dir, rho), f.u, y));
    }
    pts.push(row);
  }
  return { pts, lip };
}
