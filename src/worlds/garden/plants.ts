import * as THREE from "three";
import { hsl, seeded, Shape } from "./kit";
import { sizeOf, type Plant } from "./sim";
import { SPECIES } from "./species";

export interface Look {
  wilt: number;
  open: number;
  cycle: number;
}

export interface Built {
  solid: Shape;
  glow: Shape;
  lamps: Shape;
  head: Shape | null;
  headAt: THREE.Vector3;
  shoots: { at: THREE.Vector3; dir: THREE.Vector3 }[];
  fruits: THREE.Vector3[];
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const BROWN = hsl(0.08, 0.28, 0.34);
const PALE = hsl(0.12, 0.35, 0.82);

const leafColor = (p: Plant, base: THREE.Color, wilt: number) => {
  if (p.dead) return BROWN.clone();
  const c = base.clone();
  if (p.g.mix) c.lerp(hsl(SPECIES[p.g.mix].hue, 0.45, 0.42), 0.18);
  return c.lerp(hsl(0.13, 0.5, 0.5), wilt * 0.55);
};

const flowerColor = (p: Plant) => (p.dead ? BROWN.clone() : hsl(p.g.hue, 0.72, 0.6));

export const progress = (p: Plant) => {
  const sp = SPECIES[p.g.sp];
  return { sprout: clamp(p.growth / sp.young), young: clamp((p.growth - sp.young) / (sp.grown - sp.young)), bloom: p.growth >= sp.bloom };
};

export function lookKey(p: Plant, look: Look) {
  const pr = progress(p);
  return [p.g.sp, Math.round(sizeOf(p) * 48), Math.round(pr.sprout * 24), Math.round(pr.young * 24), pr.bloom ? 1 : 0, Math.round(look.wilt * 5), Math.round(look.open * 4), look.cycle > 0.65 ? 1 : 0, p.shoots, p.fruit, p.dead ? 1 : 0].join("|");
}

export function buildPlant(p: Plant, look: Look): Built {
  const out: Built = { solid: new Shape(), glow: new Shape(), lamps: new Shape(), head: null, headAt: V(), shoots: [], fruits: [] };
  const wilt = p.dead ? 1 : look.wilt;
  BUILD[p.g.sp](p, { ...look, wilt }, out, seeded(p.g.seed));
  return out;
}

type Builder = (p: Plant, look: Look, out: Built, r: () => number) => void;

const bell: Builder = (p, look, out, r) => {
  const s = sizeOf(p);
  const pr = progress(p);
  const green = leafColor(p, hsl(0.3, 0.5, 0.42), look.wilt);
  const n = 5 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + r() * 0.4;
    const dir = V(Math.cos(a), Math.max(0.08, 0.55 - look.wilt * 0.75), Math.sin(a));
    out.solid.leaf(V(0, 0.01, 0), dir, V(-Math.sin(a), 0, Math.cos(a)), 0.17 * s * p.g.tall * (0.8 + r() * 0.4), 0.07 * s, green, 0.3, look.wilt * 0.4);
  }
  if (pr.young <= 0) return;
  const stalks = 1 + Math.floor(r() * 2.6);
  const flower = flowerColor(p);
  const inner = flower.clone().lerp(PALE, 0.5);
  for (let k = 0; k < stalks; k++) {
    const a = (k / stalks) * Math.PI * 2 + r();
    const H = 0.5 * p.g.tall * Math.pow(pr.young, 0.7) * (0.75 + r() * 0.35);
    const out2 = V(Math.cos(a), 0, Math.sin(a));
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      const crook = Math.max(0, t - 0.6) / 0.4;
      pts.push(V().addScaledVector(out2, 0.03 + t * 0.06 + crook * 0.1).setY(H * (t - crook * crook * (0.25 + look.wilt * 0.6))));
    }
    out.solid.path(pts, 0.008, 0.005, 4, green);
    const bells = 1 + Math.floor(r() * 2);
    for (let b = 0; b < bells; b++) {
      const at = pts[pts.length - 1 - b].clone();
      if (!pr.bloom) {
        out.solid.ico(at.clone().setY(at.y - 0.015), 0.018 * s, green, 1.2);
        continue;
      }
      if (look.cycle > 0.65) {
        out.solid.ico(at.clone().setY(at.y - 0.03), 0.026, BROWN, 1.4);
        continue;
      }
      const o = 0.35 + 0.65 * look.open;
      const mouth = at.clone().setY(at.y - 0.05 - 0.02 * o);
      const shape = p.g.glow > 0.3 ? out.glow : out.solid;
      shape.cone(at, mouth, 0.034 * o * p.g.tall, 6, flower, inner);
    }
  }
};

const fern: Builder = (p, look, out, r) => {
  const s = sizeOf(p);
  const pr = progress(p);
  const u = pr.sprout;
  const green = leafColor(p, hsl(0.34, 0.48, 0.35), look.wilt);
  const n = 5 + Math.floor(r() * 3);
  const N = 10;
  for (let f = 0; f < n; f++) {
    const phi = (f / n) * Math.PI * 2 + r() * 0.5;
    const dir = V(Math.cos(phi), 0, Math.sin(phi));
    const side = V(-Math.sin(phi), 0, Math.cos(phi));
    const L = 0.7 * p.g.tall * s * (0.35 + 0.65 * u) * (0.8 + r() * 0.35);
    const seg = L / N;
    let theta = 1.35 - r() * 0.15;
    const pts = [V(0, 0, 0)];
    for (let k = 0; k < N; k++) {
      const kk = k / N;
      theta -= 0.11 + look.wilt * 0.12 + (1 - u) * 1.8 * kk * kk + (u >= 1 ? 0.04 * kk : 0);
      const last = pts[pts.length - 1];
      pts.push(last.clone().addScaledVector(dir, Math.cos(theta) * seg).setY(last.y + Math.sin(theta) * seg));
    }
    out.solid.path(pts, 0.009 * s + 0.003, 0.003, 4, green);
    if (u < 0.25) continue;
    for (let k = 2; k < N; k++) {
      const at = pts[k];
      const ahead = pts[k + 1].clone().sub(at).normalize();
      const len = 0.11 * L * (1 - (k / N) * 0.7) * clamp((u - 0.25) / 0.6);
      for (const sgn of [1, -1]) {
        const d = side.clone().multiplyScalar(sgn).addScaledVector(ahead, 0.5).addScaledVector(V(0, -1, 0), 0.25 + look.wilt * 0.6);
        out.solid.leaf(at, d, ahead, len, len * 0.45, green, 0.2);
      }
      if (pr.bloom && !p.dead && k % 2 === 0) out.solid.ico(at.clone().setY(at.y - 0.015), 0.008, hsl(0.07, 0.5, 0.3));
    }
  }
};

const cane: Builder = (p, look, out, r) => {
  const s = sizeOf(p);
  const pr = progress(p);
  const stem = leafColor(p, hsl(0.18, 0.45, 0.5), look.wilt);
  const node = stem.clone().multiplyScalar(0.7);
  const leafC = leafColor(p, hsl(0.25, 0.48, 0.42), look.wilt);
  const canes = Math.max(1, p.shoots);
  for (let i = 0; i < canes; i++) {
    const a = i * 2.39996 + r() * 0.3;
    const off = i === 0 ? 0 : 0.05 + 0.04 * Math.sqrt(i);
    const base = V(Math.cos(a) * off * Math.max(0.4, s), 0, Math.sin(a) * off * Math.max(0.4, s));
    const lean = V(Math.cos(a), 0, Math.sin(a)).multiplyScalar(0.06 + look.wilt * 0.22);
    const H = 2.6 * p.g.tall * s * (0.55 + 0.45 * r()) * (i === 0 ? 1 : 0.92);
    const m = Math.max(2, Math.round(H / 0.27));
    const seg = H / m;
    let at = base.clone();
    const rad = 0.026 + 0.018 * s;
    for (let k = 0; k < m; k++) {
      const next = at.clone().add(V(lean.x * seg, seg, lean.z * seg));
      out.solid.tube(at, next, rad, rad * 0.92, 5, stem);
      out.solid.tube(next.clone().setY(next.y - 0.012), next.clone().setY(next.y + 0.012), rad * 1.25, rad * 1.25, 5, node);
      if (k % 2 === 1 || k === m - 1) {
        const la = a + k * 1.7;
        const d = V(Math.cos(la), 0.5 - look.wilt * 0.8, Math.sin(la));
        out.solid.leaf(next, d, V(-Math.sin(la), 0, Math.cos(la)), (0.18 + 0.2 * s) * p.g.tall, 0.035, leafC, 0.15, 0.35 + look.wilt * 0.5);
      }
      at = next;
    }
    if (pr.young > 0.3 && !p.dead) out.shoots.push({ at: base.clone().lerp(at, 0.62), dir: at.clone().sub(base).normalize() });
    if (pr.bloom && !p.dead) {
      const plume = flowerColor(p).lerp(hsl(0.12, 0.8, 0.7), 0.5);
      for (let k = 0; k < 6; k++) {
        const pa = k * 1.05;
        out.solid.leaf(at, V(Math.cos(pa) * 0.4, 1, Math.sin(pa) * 0.4), V(-Math.sin(pa), 0, Math.cos(pa)), 0.16 * (0.5 + look.open * 0.6), 0.03, plume, 0.1, 0.2);
      }
    }
  }
};

const lantern: Builder = (p, look, out, r) => {
  const s = sizeOf(p);
  const pr = progress(p);
  const vine = leafColor(p, hsl(0.3, 0.35, 0.28), look.wilt);
  const leafC = leafColor(p, hsl(0.36, 0.45, 0.33), look.wilt);
  const H = 2.3 * p.g.tall * s;
  const turns = 2.2;
  const pts: THREE.Vector3[] = [];
  const N = Math.max(4, Math.round(H / 0.12));
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const a = t * turns * Math.PI * 2;
    pts.push(V(Math.cos(a) * 0.1, t * H, Math.sin(a) * 0.1));
  }
  out.solid.path(pts, 0.016 * s + 0.004, 0.006, 4, vine);
  for (let i = 2; i < pts.length; i += 2) {
    const a = r() * Math.PI * 2;
    out.solid.leaf(pts[i], V(Math.cos(a), -0.1 - look.wilt * 0.7, Math.sin(a)), V(-Math.sin(a), 0, Math.cos(a)), 0.13 * Math.max(0.5, s), 0.1 * Math.max(0.5, s), leafC, 0.35, look.wilt * 0.3);
  }
  const flower = flowerColor(p).lerp(PALE, 0.45);
  const fruit = hsl(p.g.hue, 0.9, 0.58);
  let fruits = p.fruit;
  for (let j = 0; j < p.shoots; j++) {
    const h = H * (0.3 + 0.65 * ((j + 0.5) / Math.max(1, p.shoots)));
    const a = j * 2.2 + r();
    const d = V(Math.cos(a), 0, Math.sin(a));
    const start = V(Math.cos(a) * 0.1, h, Math.sin(a) * 0.1);
    const run: THREE.Vector3[] = [start];
    for (let k = 1; k <= 5; k++) run.push(start.clone().addScaledVector(d, k * 0.09 * (0.6 + s * 0.5)).setY(h - k * k * (0.012 + look.wilt * 0.02)));
    out.solid.path(run, 0.008, 0.004, 3, vine);
    for (let k = 1; k < run.length; k++) out.solid.leaf(run[k], V(d.x, -0.3, d.z).add(V(-d.z, 0, d.x).multiplyScalar(k % 2 ? 0.8 : -0.8)), d, 0.1, 0.08, leafC, 0.3);
    const tip = run[run.length - 1];
    if (!p.dead) out.shoots.push({ at: run[2].clone(), dir: d.clone().setY(-0.2).normalize() });
    if (pr.bloom && !p.dead && look.open > 0.1) out.glow.cone(tip, tip.clone().setY(tip.y - 0.05), 0.028 * look.open, 5, flower);
    if (fruits > 0 && !p.dead) {
      fruits--;
      const f = tip.clone().setY(tip.y - 0.09);
      out.solid.tube(tip, f, 0.004, 0.004, 3, vine);
      out.lamps.ico(f.clone().setY(f.y - 0.04), 0.045, fruit, 1.25, 1);
      out.fruits.push(f.clone().setY(f.y - 0.04));
    }
  }
};

const plate: Builder = (p, look, out, r) => {
  const s = sizeOf(p);
  const pr = progress(p);
  const green = leafColor(p, hsl(0.27, 0.42, 0.42), look.wilt);
  const H = 1.5 * p.g.tall * s;
  const bend = look.wilt * 0.5;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    pts.push(V(Math.sin(t * 1.2) * 0.05 + t * t * bend * 0.6, H * t * (1 - bend * t * 0.4), 0));
  }
  out.solid.path(pts, 0.03 * s + 0.008, 0.016 * s + 0.005, 6, green);
  const leaves = 2 + Math.floor(s * 3);
  for (let i = 0; i < leaves; i++) {
    const at = pts[1 + Math.min(3, i)];
    const a = i * 2.6 + r();
    out.solid.leaf(at, V(Math.cos(a), 0.25 - look.wilt * 0.8, Math.sin(a)), V(-Math.sin(a), 0, Math.cos(a)), 0.34 * s * p.g.tall, 0.2 * s, green, 0.3, 0.2 + look.wilt * 0.4);
  }
  out.headAt.copy(pts[pts.length - 1]);
  if (pr.young < 0.6) {
    out.solid.ico(pts[pts.length - 1], 0.03 + 0.04 * s, green, 1.3);
    return;
  }
  const head = new Shape();
  const R = 0.12 + 0.2 * s;
  const petal = flowerColor(p);
  const seedy = look.cycle > 0.65;
  const core = seedy ? hsl(0.07, 0.4, 0.22) : hsl(p.g.hue + 0.03, 0.8, 0.42);
  const petals = 12;
  const open = pr.bloom ? look.open : 0;
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2;
    const lift = 1.25 - open * 1.1 + look.wilt * 0.4;
    const d = V(Math.cos(a) * Math.cos(lift), Math.sin(lift), Math.sin(a) * Math.cos(lift));
    head.leaf(V(Math.cos(a) * R * 0.5, 0, Math.sin(a) * R * 0.5), d, V(-Math.sin(a), 0, Math.cos(a)), R * 0.95, R * 0.42, pr.bloom && !seedy ? petal : green, 0.15);
  }
  head.tube(V(0, -0.02, 0), V(0, 0.03, 0), R * 0.55, R * 0.5, 10, core, true);
  if (seedy) for (let i = 0; i < 10; i++) head.ico(V(Math.cos(i * 2.4) * R * 0.3, 0.035, Math.sin(i * 2.4) * R * 0.3), 0.012, hsl(0.1, 0.3, 0.6));
  head.tube(V(0, -0.08, 0), V(0, -0.02, 0), 0.02, R * 0.3, 6, green);
  out.head = head;
};

const moss: Builder = (p, look, out, r) => {
  const s = sizeOf(p);
  const c = leafColor(p, hsl(0.42, 0.38, 0.3), look.wilt);
  const k = 3 + Math.floor(s * 7);
  for (let i = 0; i < k; i++) {
    const a = r() * Math.PI * 2;
    const d = r() * 0.42 * s;
    const at = V(Math.cos(a) * d, 0.01, Math.sin(a) * d);
    out.solid.ico(at, 0.05 + 0.08 * s * r(), c, 0.25, 0, r() * 6);
    if (look.open > 0.2 && !p.dead && i % 2 === 0) out.glow.ico(at.clone().setY(0.035), 0.012, hsl(0.45, 0.8, 0.45 + 0.3 * look.open));
  }
};

const elder: Builder = (p, look, out, r) => {
  const s = sizeOf(p);
  const pr = progress(p);
  const bark = p.dead ? BROWN : hsl(0.07, 0.3, 0.3);
  const leafC = leafColor(p, hsl(0.33, 0.42, 0.36), look.wilt);
  const trunkH = (0.5 + 1.3 * s) * p.g.tall;
  const grow = (from: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, depth: number) => {
    const to = from.clone().addScaledVector(dir, len);
    out.solid.tube(from, to, rad, rad * 0.68, 6, bark);
    if (depth === 0 || len < 0.12) {
      out.solid.ico(to, (0.22 + 0.3 * s) * (0.8 + r() * 0.4), leafC, 0.75, 0, r() * 6);
      if (pr.bloom && look.open > 0 && s > 0.6) for (let i = 0; i < 4; i++) out.solid.ico(to.clone().add(V(r() - 0.5, r() * 0.4, r() - 0.5).multiplyScalar(0.5)), 0.04, hsl(0.93, 0.6, 0.78));
      return;
    }
    const kids = 2 + (r() < 0.4 ? 1 : 0);
    for (let k = 0; k < kids; k++) {
      const a = r() * Math.PI * 2;
      const d = dir.clone().multiplyScalar(0.55).add(V(Math.cos(a), 0.35 + r() * 0.3, Math.sin(a)).multiplyScalar(0.7)).normalize();
      grow(to, d, len * (0.62 + r() * 0.15), rad * 0.62, depth - 1);
    }
  };
  const depth = s < 0.25 ? 1 : s < 0.55 ? 2 : 3;
  grow(V(), V(0.04, 1, 0.02).normalize(), trunkH, 0.05 + 0.13 * s, depth);
  for (let j = 0; j < p.shoots; j++) {
    const a = j * 2.5 + 0.7;
    const d = V(Math.cos(a), 1.4, Math.sin(a)).normalize();
    const base = V(Math.cos(a) * 0.08 * (0.5 + s), 0.02, Math.sin(a) * 0.08 * (0.5 + s));
    const tip = base.clone().addScaledVector(d, 0.35 + 0.15 * s);
    out.solid.tube(base, tip, 0.02, 0.01, 4, bark);
    out.solid.leaf(tip, d, V(-d.z, 0, d.x), 0.12, 0.08, leafC);
    out.shoots.push({ at: base.clone().lerp(tip, 0.6), dir: d.clone() });
  }
  if (p.fruit > 0 && !p.dead) {
    const f = V(0.35 * s, trunkH * 0.92, 0.1);
    out.lamps.ico(f, 0.07, hsl(0.13, 0.95, 0.6), 1.15, 1);
    out.fruits.push(f);
  }
};

const cap: Builder = (p, look, out, r) => {
  const s = sizeOf(p);
  const n = 3 + Math.floor(r() * 3);
  const stem = p.dead ? BROWN : hsl(0.12, 0.2, 0.82);
  const top = p.dead ? BROWN : hsl(p.g.hue, 0.55, 0.5 + 0.15 * look.open);
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const d = i === 0 ? 0 : 0.05 + r() * 0.09;
    const h = (0.06 + 0.12 * s) * (0.6 + r() * 0.6) * (1 - look.wilt * 0.5);
    const base = V(Math.cos(a) * d, 0, Math.sin(a) * d);
    const head = base.clone().setY(h);
    out.solid.tube(base, head, 0.012, 0.009, 5, stem);
    const capR = (0.03 + 0.05 * s) * (0.7 + r() * 0.5);
    (look.open > 0.3 && !p.dead ? out.glow : out.solid).cone(head.clone().setY(h + capR * 0.7), head.clone().setY(h - capR * 0.15), capR, 7, top, top.clone().multiplyScalar(0.6));
  }
};

const BUILD: Record<Plant["g"]["sp"], Builder> = { bell, fern, cane, lantern, plate, moss, elder, cap };

export function buildCutting(sp: Plant["g"]["sp"]) {
  const s = new Shape();
  const stem = sp === "cane" ? hsl(0.18, 0.45, 0.5) : sp === "elder" ? hsl(0.07, 0.3, 0.3) : hsl(0.3, 0.35, 0.28);
  s.tube(V(0, -0.15, 0), V(0, 0.15, 0), 0.016, 0.012, 5, stem);
  s.leaf(V(0, 0.1, 0), V(1, 0.6, 0), V(0, 0, 1), 0.12, 0.05, hsl(0.32, 0.45, 0.4));
  s.leaf(V(0, 0.02, 0), V(-1, 0.5, 0.3), V(0, 0, 1), 0.1, 0.05, hsl(0.32, 0.45, 0.36));
  return s;
}

export function buildSeed(hue: number) {
  const s = new Shape();
  s.ico(V(), 0.028, hsl(hue, 0.35, 0.42), 0.7, 0);
  return s;
}
