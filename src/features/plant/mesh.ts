import { ramps, rgb, type PaletteName } from "../../palette";
import type { Mesh, V } from "../moon/mesh";
import { branchYaw, FLOWER_AT, heightAt, leaf, leafY, leafYaw, leftRoom, maturity, radius, rand, rightRoom, spacing, stemAt, twigOf, type Kind, type Leaf } from "./model";

const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => mul(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));
const mix = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const color = (name: PaletteName) => rgb(name) as V;
const hex = (h: string): V => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as V;
const UP: V = [0, 1, 0];
const FACE: V = [0, 0, 1];
const ZERO: V = [0, 0, 0];

const STEM_HULL = 0.8;
const LEAF_HULL = 0.8;
const BACK = 0.6;
const RING = 14;
const SIDES = 6;
export const SEED_Y = 30;

export type Part = "leaf" | "branch" | "bird" | "stem" | "flower";

export interface Hit {
  k: number;
  part: Part;
  pts: V[];
  r: number;
}

export class Tris {
  hits: Hit[] = [];
  p: number[] = [];
  n: number[] = [];
  c: number[] = [];
  h: number[] = [];
  parts: Mesh[] = [];

  add(part: { mesh: Mesh; hits: Hit[] }) {
    this.parts.push(part.mesh);
    this.hits.push(...part.hits);
  }

  tri(a: V, b: V, c: V, out: V, tone: V, ha: V, hb: V, hc: V) {
    let n = cross(sub(b, a), sub(c, a));
    const len = Math.hypot(n[0], n[1], n[2]);
    if (len < 1e-9) return;
    n = mul(n, 1 / len);
    if (dot(n, out) < 0) {
      [b, c, hb, hc] = [c, b, hc, hb];
      n = mul(n, -1);
    }
    this.p.push(...a, ...b, ...c);
    this.n.push(...n, ...n, ...n);
    this.c.push(...tone, ...tone, ...tone);
    this.h.push(...ha, ...hb, ...hc);
  }

  sheet(a: V, b: V, c: V, up: V, tone: V, ha: V, hb: V, hc: V) {
    const n = unit(cross(sub(b, a), sub(c, a)));
    const top = dot(n, up) >= 0 ? n : mul(n, -1);
    const lift = mul(top, BACK);
    const drop = mul(top, -BACK);
    this.tri(a, b, c, top, tone, add(ha, lift), add(hb, lift), add(hc, lift));
    this.tri(a, b, c, mul(top, -1), mul(tone, 0.82), add(ha, drop), add(hb, drop), add(hc, drop));
  }

  get count() {
    return this.p.length / 3 + this.parts.reduce((n, m) => n + m.count, 0);
  }
}

function join(own: number[], parts: Float32Array[]) {
  const out = new Float32Array(own.length + parts.reduce((n, a) => n + a.length, 0));
  out.set(own);
  let at = own.length;
  for (const a of parts) {
    out.set(a, at);
    at += a.length;
  }
  return out;
}

export function toMesh(t: Tris): Mesh {
  const parts = t.parts;
  return {
    positions: join(t.p, parts.map((m) => m.positions)),
    normals: join(t.n, parts.map((m) => m.normals)),
    colors: join(t.c, parts.map((m) => m.colors)),
    hull: join(t.h, parts.map((m) => m.hull)),
    count: t.count,
  };
}

interface Ring {
  at: V;
  tangent: V;
  r: number;
  tone: V;
}

function rings(t: Tris, list: Ring[], cap: boolean, seed: number) {
  const shade = rand(seed);
  const built = list.map(({ at, tangent, r }) => {
    const a = unit(cross(tangent, Math.abs(tangent[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
    const b = cross(tangent, a);
    return Array.from({ length: SIDES }, (_, q) => {
      const th = (q / SIDES) * Math.PI * 2;
      const h = add(mul(a, Math.cos(th)), mul(b, Math.sin(th)));
      return { v: add(at, mul(h, r)), h: mul(h, STEM_HULL) };
    });
  });
  for (let j = 0; j + 1 < built.length; j++) {
    const axis = mul(add(list[j].at, list[j + 1].at), 0.5);
    for (let q = 0; q < SIDES; q++) {
      const [A, B, C, D] = [built[j][q], built[j][(q + 1) % SIDES], built[j + 1][(q + 1) % SIDES], built[j + 1][q]];
      const out = sub(mul(add(add(A.v, B.v), add(C.v, D.v)), 0.25), axis);
      const tone = mul(list[j].tone, 0.93 + 0.12 * shade());
      t.tri(A.v, B.v, C.v, out, tone, A.h, B.h, C.h);
      t.tri(A.v, C.v, D.v, out, tone, A.h, C.h, D.h);
    }
  }
  if (!cap) return;
  const end = list[list.length - 1];
  const apex = add(end.at, mul(end.tangent, end.r * 2.4));
  const ah = mul(end.tangent, STEM_HULL);
  const ring = built[built.length - 1];
  for (let q = 0; q < SIDES; q++) {
    const [A, B] = [ring[q], ring[(q + 1) % SIDES]];
    t.tri(A.v, B.v, apex, sub(mul(add(A.v, B.v), 0.5), end.at), mul(end.tone, 1.05), A.h, B.h, ah);
  }
}

function tube(t: Tris, points: V[], radii: number[], tone: V, seed: number) {
  const tangent = (j: number) => unit(sub(points[Math.min(j + 1, points.length - 1)], points[Math.max(j - 1, 0)]));
  rings(t, points.map((at, j) => ({ at, tangent: tangent(j), r: radii[j], tone })), true, seed);
}

const stemTangent = (y: number) => unit(sub(stemAt(y + 1), stemAt(y - 1)));
const GREEN = ramps.leaf.map(hex);
const stemTone = (y: number, h: number) => {
  const age = h - y;
  const green = mix(GREEN[3], GREEN[6], Math.min(1, age / 500));
  return mix(green, hex(ramps.leather[3]), Math.min(0.4, Math.max(0, (age - 2500) / 8000)));
};

function stem(t: Tris, y0: number, y1: number, h: number, cap: boolean) {
  const ys = [y0];
  for (let y = Math.floor(y0 / RING + 1) * RING; y < y1; y += RING) ys.push(y);
  ys.push(y1);
  if (ys.length < 2 || y1 <= y0) return;
  rings(t, ys.map((y) => ({ at: stemAt(y), tangent: stemTangent(y), r: radius(y, h), tone: stemTone(y, h) })), cap, Math.round(y0));
  t.hits.push({ k: -1, part: "stem", pts: ys.map((y) => stemAt(y)), r: radius((y0 + y1) / 2, h) + 3 });
}

type Outline = [number, number][];

const OUTLINES: Record<"drop" | "lance" | "ivy", Outline> = {
  drop: [[0, 0], [0.12, 0.55], [0.4, 1], [0.72, 0.78], [1, 0]],
  lance: [[0, 0], [0.1, 0.5], [0.3, 0.92], [0.55, 1], [0.8, 0.6], [1, 0]],
  ivy: [[0, 0], [-0.1, 0.62], [0.1, 1], [0.3, 0.72], [0.46, 0.88], [0.68, 0.42], [1, 0]],
};

function toothed(teeth: number): Outline {
  const pts: Outline = [[0, 0]];
  for (let j = 1; j < teeth * 2; j++) {
    const u = j / (teeth * 2);
    pts.push([u, Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 0.7 * (j % 2 ? 1 : 0.72)]);
  }
  pts.push([1, 0]);
  return pts;
}

function slit(slits: number): Outline {
  const pts: Outline = [[0, 0], [-0.06, 0.6]];
  for (let j = 0; j < slits; j++) {
    const u = 0.1 + (0.75 * j) / slits;
    const env = Math.sin(Math.PI * Math.min(1, 0.15 + u)) ** 0.6;
    pts.push([u, env], [u + 0.09, env * 0.34]);
  }
  pts.push([0.86, 0.5], [1, 0]);
  return pts;
}

interface Frame {
  origin: V;
  f: V;
  s: V;
  n: V;
}

interface Blade {
  length: number;
  width: number;
  outline: Outline;
  fold: number;
  bend: number;
  tone: V;
  vein: V;
  variegated: boolean;
}

const arc = (fr: Frame, bend: number, length: number, u: number) => {
  const a = bend * u;
  const along = Math.abs(bend) < 1e-4 ? u : Math.sin(a) / bend;
  const up = Math.abs(bend) < 1e-4 ? 0 : (1 - Math.cos(a)) / bend;
  return {
    c: add(fr.origin, add(mul(fr.f, along * length), mul(fr.n, up * length))),
    tg: unit(add(mul(fr.f, Math.cos(a)), mul(fr.n, Math.sin(a)))),
    nl: sub(mul(fr.n, Math.cos(a)), mul(fr.f, Math.sin(a))),
  };
};

function blade(t: Tris, fr: Frame, b: Blade, seed: number) {
  const r = rand(seed);
  const mid = arc(fr, b.bend, b.length, 0.5).c;
  const last = b.outline.length - 1;
  for (const side of [1, -1]) {
    const pts = b.outline.map(([u, w], j) => {
      const { c, nl } = arc(fr, b.bend, b.length, u);
      const half = w * b.width * b.length * 0.5;
      const v = add(c, add(mul(fr.s, side * half), mul(nl, b.fold * half)));
      const edge = w > 0 || j === 0 || j === last;
      return { v, m: arc(fr, b.bend, b.length, Math.max(0, u)).c, h: edge ? mul(unit(sub(v, mid)), LEAF_HULL) : ZERO };
    });
    for (let j = 0; j < last; j++) {
      const [A, B] = [pts[j], pts[j + 1]];
      const shade = (side > 0 ? 1 : 0.9) * (0.94 + 0.1 * r());
      const inner = b.variegated && j % 2 ? b.vein : mix(b.tone, b.vein, 0.22);
      t.sheet(A.m, A.v, B.v, fr.n, mul(b.tone, shade), ZERO, A.h, B.h);
      t.sheet(A.m, B.v, B.m, fr.n, mul(inner, shade), ZERO, B.h, ZERO);
    }
  }
}

const turn = (fr: Frame, angle: number, origin: V): Frame => ({
  origin,
  f: add(mul(fr.f, Math.cos(angle)), mul(fr.s, Math.sin(angle))),
  s: sub(mul(fr.s, Math.cos(angle)), mul(fr.f, Math.sin(angle))),
  n: fr.n,
});

function frame(at: V, d: V, yaw: number, rise: number): Frame {
  const dir: V = [Math.cos(yaw), 0, Math.sin(yaw)];
  const flat = unit(sub(dir, mul(d, dot(dir, d))));
  const f = unit(add(mul(flat, Math.cos(rise)), mul(d, Math.sin(rise))));
  let n = cross(f, unit(cross(d, f)));
  if (n[1] < 0) n = mul(n, -1);
  const face = sub(FACE, mul(f, dot(FACE, f)));
  n = unit(add(n, mul(face, 0.9)));
  return { origin: at, f, s: unit(cross(n, f)), n };
}

export interface Open {
  grow: number;
  open: number;
  swing?: number;
  roll?: number;
  hop?: number;
  dew?: number;
}

const ease = (x: number) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;

function blades(t: Tris, spec: Leaf, fr: Frame, length: number, e: number, roll: number) {
  const paper = spec.special === "paper";
  const rest = spec.special === "sleepy" ? 0.9 : paper ? -0.15 : -spec.droop;
  const base: Blade = {
    length,
    width: spec.width,
    outline: OUTLINES.drop,
    fold: lerp(lerp(2.6, paper ? 0.04 : spec.fold, e), 1.4, roll),
    bend: lerp(lerp(3.4, rest, e), 6, roll),
    tone: paper ? mix(hex(spec.tone), color("cream"), 0.45) : hex(spec.tone),
    vein: paper ? color("cream") : hex(spec.vein),
    variegated: spec.variegated || paper,
  };
  const kinds: Record<Kind, () => void> = {
    drop: () => blade(t, fr, base, spec.k),
    lance: () => blade(t, fr, { ...base, outline: OUTLINES.lance }, spec.k),
    tooth: () => blade(t, fr, { ...base, outline: toothed(spec.parts) }, spec.k),
    ivy: () => blade(t, fr, { ...base, outline: OUTLINES.ivy }, spec.k),
    split: () => blade(t, fr, { ...base, outline: slit(spec.parts) }, spec.k),
    fern: () => {
      blade(t, fr, { ...base, width: 0.07, outline: OUTLINES.lance, fold: 0 }, spec.k);
      for (let i = 0; i < spec.parts; i++) {
        const u = 0.18 + (0.72 * i) / spec.parts;
        const { c, tg } = arc(fr, base.bend, length, u);
        const local = { origin: c, f: tg, s: fr.s, n: unit(cross(tg, fr.s)) };
        for (const side of [1, -1])
          blade(t, turn(local, side * lerp(0.3, 1.0, e), c), { ...base, length: length * 0.42 * (1 - 0.55 * u), width: 0.5, bend: base.bend * 0.6 }, spec.k * 31 + i * 2 + side);
      }
    },
    fan: () => {
      for (let i = 0; i < spec.parts; i++) {
        const a = (i / (spec.parts - 1) - 0.5) * lerp(0.4, 2.3, e);
        blade(t, turn(fr, a, fr.origin), { ...base, length: length * (1 - 0.3 * Math.abs(a)), width: 0.3, outline: OUTLINES.lance }, spec.k * 17 + i);
      }
    },
  };
  kinds[spec.kind]();
}

function leafAt(t: Tris, spec: Leaf, at: V, d: V, stemR: number, size: number, o: Open, yaw = spec.yaw, hit = spec.k) {
  const e = ease(o.open);
  const swing = o.swing ?? 0;
  const fr = frame(at, d, yaw + swing, lerp(1.35, spec.rise, e) + swing * 0.4);
  const length = spec.length * size * o.grow;
  const petiole = length * (spec.kind === "fern" || spec.kind === "fan" ? 0.3 : 0.2);
  const start = add(at, mul(fr.f, stemR * 0.6));
  const end = add(start, mul(fr.f, petiole));
  const stalk = Math.max(1.4, stemR * 0.35);
  tube(t, [start, end], [stalk, stalk * 0.75], GREEN[4], spec.k);
  const roll = o.roll ?? 0;
  blades(t, spec, { ...fr, origin: end }, length, e, roll);
  const bend = lerp(lerp(3.4, -spec.droop, e), 6, roll);
  const wide = spec.kind === "fan" || spec.kind === "fern" ? 0.36 : spec.width * 0.42;
  t.hits.push({ k: hit, part: "leaf", pts: [end, arc({ ...fr, origin: end }, bend, length, 0.5).c, arc({ ...fr, origin: end }, bend, length, 0.95).c], r: Math.max(5, length * wide) });
  if (spec.special === "dew" && (o.dew ?? 1) > 0.05 && e > 0.9) {
    const { c, nl } = arc({ ...fr, origin: end }, bend, length, 0.55);
    const drop = 3.4 * size * (o.dew ?? 1);
    blob(t, add(c, mul(nl, drop * 0.9)), [fr.f, nl, fr.s], [drop, drop * 0.85, drop], color("crystal"), spec.k);
  }
}

function blob(t: Tris, c: V, axes: [V, V, V], radii: V, tone: V, seed: number) {
  const shade = rand(seed);
  const [fw, up, sd] = axes;
  const LAT = 4;
  const LON = 7;
  const at = (i: number, j: number): V => {
    const th = (i / LAT) * Math.PI;
    const ph = (j / LON) * Math.PI * 2;
    return add(c, add(mul(up, radii[1] * Math.cos(th)), add(mul(fw, radii[0] * Math.sin(th) * Math.cos(ph)), mul(sd, radii[2] * Math.sin(th) * Math.sin(ph)))));
  };
  const hull = (p: V) => mul(unit(sub(p, c)), STEM_HULL);
  for (let i = 0; i < LAT; i++) {
    for (let j = 0; j < LON; j++) {
      const [A, B, C, D] = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)];
      const tone2 = mul(tone, 0.92 + 0.14 * shade());
      const out = sub(mul(add(add(A, B), add(C, D)), 0.25), c);
      t.tri(A, B, C, out, tone2, hull(A), hull(B), hull(C));
      t.tri(A, C, D, out, tone2, hull(A), hull(C), hull(D));
    }
  }
}

function nest(t: Tris, at: V, size: number, bird: PaletteName, seed: number, hop = 0) {
  const r = rand(seed);
  const n = 22 * size;
  const twig = ramps.leather.map(hex);
  rings(t, [0, 0.22, 0.45, 0.55].map((y, i) => ({ at: add(at, mul(UP, (y - 0.2) * n)), tangent: UP, r: [0.45, 0.95, 1.0, 0.78][i] * n, tone: twig[1 + ((i + seed) % 4)] })), false, seed);
  const b = 34 * size;
  const yaw = (r() - 0.5) * 2.4 + (r() < 0.5 ? 0 : Math.PI);
  const fw = unit([Math.cos(yaw), 0, Math.sin(yaw) * 0.6 + 0.4]);
  const sd = unit(cross(fw, UP));
  const axes: [V, V, V] = [fw, UP, sd];
  const body = add(at, mul(UP, 0.42 * n + hop));
  t.hits.push({ k: seed, part: "bird", pts: [body, add(body, mul(fw, 0.42 * b))], r: 0.55 * b });
  const flap = Math.min(1, hop / 6);
  const tone = color(bird);
  blob(t, body, axes, [0.55 * b, 0.4 * b, 0.42 * b], tone, seed + 1);
  const head = add(body, add(mul(fw, 0.42 * b), mul(UP, 0.4 * b)));
  blob(t, head, axes, [0.3 * b, 0.3 * b, 0.3 * b], mix(tone, color("cream"), 0.15), seed + 2);
  tube(t, [add(head, mul(fw, 0.24 * b)), add(head, add(mul(fw, 0.5 * b), mul(UP, -0.04 * b)))], [0.09 * b, 0.04 * b], color(bird === "gold" ? "berry" : "gold-lo"), seed + 3);
  for (const side of [1, -1]) {
    blob(t, add(head, add(mul(fw, 0.14 * b), add(mul(UP, 0.08 * b), mul(sd, side * 0.24 * b)))), axes, [0.06 * b, 0.07 * b, 0.06 * b], color("ink"), seed + 4);
    const wing = add(body, mul(sd, side * 0.4 * b));
    const lift = add(mul(UP, flap * 0.5 * b), mul(sd, side * flap * 0.4 * b));
    t.sheet(add(wing, mul(fw, 0.25 * b)), add(wing, add(mul(fw, -0.5 * b), add(mul(UP, 0.2 * b), lift))), add(wing, add(mul(fw, -0.1 * b), add(mul(UP, -0.12 * b), lift))), mul(sd, side), mix(tone, color("ink"), 0.3), ZERO, mul(fw, -LEAF_HULL), ZERO);
  }
  const tail = add(body, mul(fw, -0.45 * b));
  t.sheet(add(tail, mul(sd, 0.14 * b)), add(tail, mul(sd, -0.14 * b)), add(tail, add(mul(fw, -0.5 * b), mul(UP, 0.32 * b))), UP, mix(tone, color("ink"), 0.35), ZERO, ZERO, mul(fw, -LEAF_HULL));
}

export const PETAL_MOST = 65;
export const BLOOM_REACH = 1.5;
function flower(t: Tris, h: number, o: Open) {
  const e = ease(o.open);
  const tip = stemAt(h);
  const axis = unit(add(stemTangent(h), mul(FACE, 0.7)));
  const petal = (45 + Math.min(PETAL_MOST - 45, 0.004 * (h - heightAt(FLOWER_AT)))) * o.grow;
  const nod = Math.min(petal, Math.max(0, leftRoom() - petal * BLOOM_REACH));
  const center = add(tip, [-nod, petal * 0.35, 0]);
  const neck = Math.max(1.6, radius(h, h));
  tube(t, [tip, add(tip, [-nod * 0.25, petal * 0.3, 0]), add(center, mul(axis, -2))], [neck, neck * 0.9, neck * 0.8], GREEN[4], 991);
  const spin = o.swing ?? 0;
  const layers: [number, number, PaletteName, PaletteName, number, number][] = [
    [8, 1, "berry", "cream", 0.22, 0],
    [5, 0.62, "cream", "gold-hi", 0.6, 0.4],
  ];
  for (const [count, scale, tone, vein, rise, turnBy] of layers) {
    for (let i = 0; i < count; i++) {
      const fr = frame(center, axis, ((i + turnBy) / count) * Math.PI * 2 + spin, lerp(1.45, rise, e));
      blade(t, fr, { length: petal * scale, width: 0.62, outline: OUTLINES.drop, fold: lerp(1.2, 0.25, e), bend: lerp(1.5, -0.3, e), tone: color(tone), vein: color(vein), variegated: true }, 900 + i + count);
    }
  }
  const up = axis;
  const fw = unit(cross(up, [1, 0, 0]));
  blob(t, add(center, mul(up, 2)), [fw, up, unit(cross(fw, up))], [0.2 * petal, 0.1 * petal, 0.2 * petal], color("gold"), 990);
  t.hits.push({ k: 0, part: "flower", pts: [center], r: petal * 0.9 });
}

function branch(t: Tris, spec: Leaf, at: V, d: V, stemR: number, size: number, o: Open) {
  const e = ease(o.open);
  const yaw = branchYaw(spec);
  const out: V = [Math.cos(yaw), 0, Math.sin(yaw)];
  const reach = twigOf(spec) * size * o.grow;
  const steps = 10;
  let dir = unit(add(mul(out, 0.8), mul(d, lerp(1.6, 0.5, e))));
  const pts: V[] = [add(at, mul(dir, -stemR * 0.5))];
  for (let i = 0; i < steps; i++) {
    pts.push(add(pts[pts.length - 1], mul(dir, reach / steps)));
    dir = unit(mix(dir, UP, 0.12));
  }
  const tip = pts[pts.length - 1];
  const curl = reach * 0.08;
  for (let i = 1; i <= 6; i++) {
    const a = (i / 6) * Math.PI * 1.6 * e;
    pts.push(add(tip, add(mul(dir, Math.sin(a) * curl), mul(out, (Math.cos(a) - 1) * -curl))));
  }
  const r0 = Math.max(1.8, stemR * 0.55);
  tube(t, pts, pts.map((_, i) => lerp(r0, 1.2, i / (pts.length - 1))), GREEN[5], spec.k * 7);
  t.hits.push({ k: spec.k, part: "branch", pts: pts.filter((_, i) => i % 2 === 0), r: r0 + 3 });
  const small = { ...spec, length: spec.length * 0.6, special: null };
  for (let i = 0; i < spec.branch; i++) {
    const j = Math.min(steps, 2 + Math.round(((steps - 2) * (i + 1)) / spec.branch));
    const bd = unit(sub(pts[j], pts[j - 1]));
    leafAt(t, { ...small, k: spec.k * 13 + i }, pts[j], bd, lerp(r0, 1.2, j / (pts.length - 1)), size, o, leafYaw(small, yaw + (i % 2 ? 1.3 : -1.3), rightRoom() - pts[j][0], leftRoom() + pts[j][0]), spec.k);
  }
  if (spec.bird) nest(t, pts[steps - 3], size * o.grow, spec.bird, spec.k, o.hop ?? 0);
}

function addLeaf(t: Tris, k: number, h: number, o: Open) {
  const spec = leaf(k);
  const at = stemAt(spec.y);
  const d = stemTangent(spec.y);
  const r = radius(spec.y, h);
  const size = maturity(k, h);
  leafAt(t, spec, at, d, r, size, o, leafYaw(spec));
  if (spec.twin) leafAt(t, { ...spec, k: k + 100_000, special: null }, at, d, r, size, o, leafYaw(spec, spec.yaw + Math.PI), k);
  if (spec.branch) branch(t, spec, at, d, r, size, o);
}

export const SEEDS: readonly number[] = [-2, -3];
export const isSeed = (k: number) => SEEDS.includes(k);
export const leafBase = (k: number) => (isSeed(k) ? SEED_Y : leafY(k));

function seedLeaf(t: Tris, i: number, h: number, o: Open) {
  const at = stemAt(SEED_Y);
  const swing = o.swing ?? 0;
  const fr = frame(at, UP, i * Math.PI + 0.6 + swing, 0.25 + swing * 0.4);
  const origin = add(at, mul(fr.f, radius(SEED_Y, h) * 0.6));
  const length = 15 * o.grow;
  blade(t, { ...fr, origin }, { length, width: 0.85, outline: OUTLINES.drop, fold: 0.3, bend: -0.6, tone: GREEN[1], vein: GREEN[0], variegated: false }, 7 + i * Math.PI);
  const along = (u: number) => arc({ ...fr, origin }, -0.6, length, u).c;
  t.hits.push({ k: SEEDS[i], part: "leaf", pts: [origin, along(0.5), along(0.95)], r: Math.max(8, length * 0.6) });
}

const OPEN: Open = { grow: 1, open: 1 };
const firstLeaf = (y: number) => {
  let k = 1;
  while (leafY(k) < y) k++;
  return k;
};

const KEEP = 800;
const built = new Map<string, { mesh: Mesh; hits: Hit[] }>();
function still(k: number, h: number) {
  const key = `${k}|${h}|${leftRoom()}|${rightRoom()}`;
  let part = built.get(key);
  if (!part) {
    const t = new Tris();
    addLeaf(t, k, h, OPEN);
    part = { mesh: toMesh(t), hits: t.hits };
    if (built.size >= KEEP) built.clear();
    built.set(key, part);
  }
  return part;
}

function leaves(t: Tris, y0: number, y1: number, count: number, h: number, open: ReadonlyMap<number, Open>, skip: ReadonlySet<number>) {
  for (let k = firstLeaf(y0); k <= count && leafY(k) < y1; k++) {
    if (skip.has(k)) continue;
    const o = open.get(k);
    if (o) addLeaf(t, k, h, o);
    else t.add(still(k, h));
  }
  if (SEED_Y >= y0 && SEED_Y < y1 && SEED_Y <= h) for (const [i, k] of SEEDS.entries()) if (!skip.has(k)) seedLeaf(t, i, h, open.get(0) ?? OPEN);
}

export const SECTION = 480;

const NONE: ReadonlySet<number> = new Set();

export function sectionTris(j: number, cut: number, count: number, h: number, skip = NONE, open: ReadonlyMap<number, Open> = new Map()) {
  const t = new Tris();
  const y0 = j * SECTION;
  const y1 = Math.min(cut, y0 + SECTION);
  stem(t, j === 0 ? -12 : y0, y1, h, false);
  leaves(t, y0, y1, count, h, open, skip);
  return t;
}

export function eventTris(k: number, h: number, o: Open) {
  const t = new Tris();
  if (isSeed(k)) seedLeaf(t, SEEDS.indexOf(k), h, o);
  else addLeaf(t, k, h, o);
  return t;
}

export function tipTris(cut: number, count: number, h: number, open: ReadonlyMap<number, Open>, stretch = 0, bloom: Open | null = null, skip = NONE) {
  const t = new Tris();
  stem(t, cut === 0 ? -12 : cut, h + stretch, h, true);
  leaves(t, cut, Infinity, count, h, open, skip);
  if (bloom) flower(t, h + stretch, bloom);
  return t;
}

export const tipStart = (h: number) => Math.max(0, Math.floor((h - 60 - 2 * spacing(h)) / SECTION) * SECTION);

export const POT = { depth: 26, rim: 19 };

export function potMesh() {
  const t = new Tris();
  const clay = ramps.clay.map(hex);
  const { depth, rim } = POT;
  const lathe: [number, number, V][] = [
    [0.62, -depth, clay[4]],
    [0.8, -7, clay[3]],
    [1, -7, clay[2]],
    [1, 2, clay[1]],
    [0.88, 2, clay[1]],
    [0.86, -2, clay[4]],
  ];
  rings(t, lathe.map(([r, y, tone]) => ({ at: [0, y, 0] as V, tangent: UP, r: r * rim, tone })), false, 5);
  const soil = hex(ramps.leather[5]);
  const ring = Array.from({ length: SIDES }, (_, q) => {
    const th = (q / SIDES) * Math.PI * 2;
    return [Math.cos(th) * 0.86 * rim, -2, -Math.sin(th) * 0.86 * rim] as V;
  });
  for (let q = 0; q < SIDES; q++) t.tri([0, -1, 0], ring[q], ring[(q + 1) % SIDES], UP, mul(soil, 0.9 + 0.1 * (q % 2)), UP, ZERO, ZERO);
  const base = ring.map((p) => [p[0] * 0.72, -depth, p[2] * 0.72] as V);
  for (let q = 0; q < SIDES; q++) t.tri([0, -depth, 0], base[q], base[(q + 1) % SIDES], mul(UP, -1), clay[5], mul(UP, -STEM_HULL), ZERO, ZERO);
  return toMesh(t);
}
