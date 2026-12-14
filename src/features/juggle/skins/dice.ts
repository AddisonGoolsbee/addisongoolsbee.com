import { BufferGeometry, DodecahedronGeometry, IcosahedronGeometry, OctahedronGeometry, TetrahedronGeometry, Vector3 } from "three";
import type { PaletteName } from "../../../palette";
import { Build, ballOf, cached, convex, decal, fit, type P3, type Skin } from "./kit/look";

interface Face {
  center: Vector3;
  normal: Vector3;
  up: Vector3;
  inradius: number;
}

function facesOf(g: BufferGeometry): Face[] {
  const pos = g.getAttribute("position");
  const groups: { normal: Vector3; pts: Vector3[] }[] = [];
  for (let i = 0; i < pos.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(pos, i + k));
    const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    let group = groups.find((f) => f.normal.dot(n) > 0.999);
    if (!group) groups.push((group = { normal: n, pts: [] }));
    for (const p of [a, b, c]) if (!group.pts.some((q) => q.distanceTo(p) < 1e-4)) group.pts.push(p);
  }
  return groups.map(({ normal, pts }) => {
    const center = pts.reduce((s, p) => s.add(p), new Vector3()).divideScalar(pts.length);
    const far = pts.reduce((best, p) => (p.distanceTo(center) > best.distanceTo(center) + 1e-4 ? p : best));
    const ordered = [...pts].sort((p, q) => angle(p, center, normal, far) - angle(q, center, normal, far));
    let inradius = Infinity;
    ordered.forEach((p, k) => {
      const q = ordered[(k + 1) % ordered.length];
      const e = q.clone().sub(p).normalize();
      const d = center.clone().sub(p);
      inradius = Math.min(inradius, d.sub(e.multiplyScalar(d.dot(e))).length());
    });
    return { center, normal, up: far.clone().sub(center).normalize(), inradius };
  });
}

function angle(p: Vector3, c: Vector3, n: Vector3, ref: Vector3) {
  const x = ref.clone().sub(c).normalize();
  const y = n.clone().cross(x);
  const d = p.clone().sub(c);
  return Math.atan2(d.dot(y), d.dot(x));
}

function chamfered(g: BufferGeometry, t: number) {
  const pos = g.getAttribute("position");
  const pts: P3[] = [];
  const faces = facesOf(g);
  for (let i = 0; i < pos.count; i += 3) {
    const tri = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(pos, i + k));
    for (let k = 0; k < 3; k++) {
      const [v, w] = [tri[k], tri[(k + 1) % 3]];
      const shared = faces.filter((f) => Math.abs(f.normal.dot(v.clone().sub(f.center))) < 1e-4 && Math.abs(f.normal.dot(w.clone().sub(f.center))) < 1e-4);
      if (shared.length < 2) continue;
      pts.push(v.clone().lerp(w, t).toArray() as P3, w.clone().lerp(v, t).toArray() as P3);
    }
  }
  return convex(pts);
}

const SEGMENTS: Record<string, [number, number, number, number]> = {
  a: [-1, 2, 1, 2],
  b: [1, 2, 1, 0],
  c: [1, 0, 1, -2],
  d: [-1, -2, 1, -2],
  e: [-1, 0, -1, -2],
  f: [-1, 2, -1, 0],
  g: [-1, 0, 1, 0],
};

const DIGITS = ["abcdef", "bc", "abged", "abgcd", "fgbc", "afgcd", "afgedc", "abc", "abcdefg", "abcdfg"];

function numeral(b: Build, text: string, face: Face, height: number, ink: PaletteName) {
  const up = face.up.clone().negate();
  const right = up.clone().cross(face.normal).normalize();
  const unit = height / 4;
  const stroke = unit * 0.62;
  const width = 2 * unit;
  const gap = unit * 1.1;
  const total = text.length * width + (text.length - 1) * gap;
  const at = (x: number, y: number) => face.center.clone().add(right.clone().multiplyScalar(x)).add(up.clone().multiplyScalar(y));
  const quad = (x0: number, y0: number, x1: number, y1: number) => {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    const ux = dx / len;
    const uy = dy / len;
    const h = stroke / 2;
    const [ax, ay, bx, by] = [x0 - ux * h, y0 - uy * h, x1 + ux * h, y1 + uy * h];
    const pts = [at(ax - uy * h, ay + ux * h), at(bx - uy * h, by + ux * h), at(bx + uy * h, by - ux * h), at(ax + uy * h, ay - ux * h)];
    b.add(decal(pts.map((p) => p.toArray() as P3), face.normal), ink, { outline: false, jitter: 0 });
  };
  [...text].forEach((ch, k) => {
    const ox = -total / 2 + width / 2 + k * (width + gap);
    for (const s of DIGITS[Number(ch)]) {
      const [x0, y0, x1, y1] = SEGMENTS[s];
      quad(ox + (x0 * width) / 2, (y0 * height) / 4, ox + (x1 * width) / 2, (y1 * height) / 4);
    }
  });
  if (text === "6" || text === "9") quad(-unit * 0.9, -height * 0.5 - stroke * 1.6, unit * 0.9, -height * 0.5 - stroke * 1.6);
}

function pips(b: Build, n: number, face: Face, ink: PaletteName) {
  const right = face.up.clone().cross(face.normal).normalize();
  const s = face.inradius * 0.52;
  const layouts: Record<number, [number, number][]> = {
    1: [[0, 0]],
    2: [[-1, -1], [1, 1]],
    3: [[-1, -1], [0, 0], [1, 1]],
    4: [[-1, -1], [1, 1], [-1, 1], [1, -1]],
    5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]],
    6: [[-1, -1], [1, 1], [-1, 1], [1, -1], [-1, 0], [1, 0]],
  };
  for (const [x, y] of layouts[n]) {
    const c = face.center.clone().add(right.clone().multiplyScalar(x * s)).add(face.up.clone().multiplyScalar(y * s));
    const r = face.inradius * (n === 1 ? 0.24 : 0.15);
    const ring = Array.from({ length: 7 }, (_, k) => {
      const a = (k / 7) * Math.PI * 2;
      return c.clone().add(right.clone().multiplyScalar(Math.cos(a) * r)).add(face.up.clone().multiplyScalar(Math.sin(a) * r)).toArray() as P3;
    });
    b.add(decal(ring, face.normal), ink, { outline: false, jitter: 0 });
  }
}

function labels(faces: Face[], sides: number, zero: boolean) {
  const order: Face[] = [];
  const left = [...faces].sort((p, q) => q.normal.y - p.normal.y || q.normal.x - p.normal.x);
  const out = new Map<Face, number>();
  while (left.length) {
    const f = left.shift()!;
    const k = left.findIndex((o) => o.normal.dot(f.normal) < -0.999);
    order.push(f);
    if (k >= 0) {
      const o = left.splice(k, 1)[0];
      out.set(f, order.length);
      out.set(o, sides + 1 - order.length);
    } else out.set(f, order.length);
  }
  return faces.map((f) => (zero ? out.get(f)! - 1 : out.get(f)!));
}

function d10() {
  const h = 1;
  const z = (h * (1 - Math.cos(Math.PI / 5))) / (1 + Math.cos(Math.PI / 5));
  const pts: P3[] = [
    [0, h, 0],
    [0, -h, 0],
  ];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    const b = a + Math.PI / 5;
    pts.push([Math.cos(a) * 0.95, z, Math.sin(a) * 0.95], [Math.cos(b) * 0.95, -z, Math.sin(b) * 0.95]);
  }
  return convex(pts);
}

interface Die {
  sides: number;
  shape: () => BufferGeometry;
  body: PaletteName;
  ink: PaletteName;
  text?: (n: number) => string;
  zero?: boolean;
  scale: number;
}

const SET: Die[] = [
  { sides: 20, shape: () => new IcosahedronGeometry(1, 0), body: "plum", ink: "gold", scale: 0.52 },
  { sides: 6, shape: () => convex([-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [x * 0.6, y * 0.6, z * 0.6] as P3)))), body: "moonlit", ink: "berry", scale: 0 },
  { sides: 12, shape: () => new DodecahedronGeometry(1, 0), body: "lagoon", ink: "moonlit", scale: 0.62 },
  { sides: 8, shape: () => new OctahedronGeometry(1, 0), body: "gold", ink: "ink", scale: 0.62 },
  { sides: 10, shape: d10, body: "berry", ink: "moonlit", zero: true, scale: 0.5 },
  { sides: 4, shape: () => new TetrahedronGeometry(1, 0), body: "crystal", ink: "ink", scale: 0.5 },
  { sides: 10, shape: d10, body: "go", ink: "ink", zero: true, text: (n) => (n === 0 ? "00" : `${n}0`), scale: 0.5 },
];

const BODIES: PaletteName[] = ["plum", "moonlit", "lagoon", "gold", "berry", "crystal", "go", "portal", "turquoise"];
const INK_ON: Record<string, PaletteName> = { plum: "gold", moonlit: "berry", lagoon: "moonlit", gold: "ink", berry: "moonlit", crystal: "ink", go: "ink", portal: "moonlit", turquoise: "gold" };

function build(i: number, round: number) {
  const die = SET[i];
  const body = round ? BODIES[(BODIES.indexOf(die.body) + round * 4) % BODIES.length] : die.body;
  const ink = INK_ON[body];
  const raw = die.shape();
  const shape = raw.index ? raw.toNonIndexed() : raw;
  const faces = facesOf(shape);
  const b = new Build().add(chamfered(shape, 0.11), body, { jitter: 0.05, seed: i });
  const values = labels(faces, die.sides, !!die.zero);
  faces.forEach((f, k) => {
    if (die.sides === 6) pips(b, values[k], f, ink);
    else {
      const text = die.text ? die.text(values[k]) : String(values[k]);
      numeral(b, text, f, f.inradius * (text.length > 1 ? die.scale * 0.82 : die.scale) * 2, ink);
    }
  });
  return fit(b.geometry(), 0.97);
}

const dice: Skin = {
  id: "dice",
  name: "Dice",
  ball: (index, seed) => {
    const i = index % SET.length;
    const round = Math.floor(index / SET.length) % 3;
    return ballOf(seed + index * 13, cached(`dice-${i}-${round}`, () => build(i, round)));
  },
};

export default dice;
