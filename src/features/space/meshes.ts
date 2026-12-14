import { berryPlanet, rgb, type PaletteName } from "../../palette";
import { buildRock, hash, norm, spot, type Mesh, type V } from "../moon/mesh";

const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const shade = (c: V, k: number): V => [c[0] * k, c[1] * k, c[2] * k];

class Soup {
  tris: { p: [V, V, V]; n: V; c: V }[] = [];

  tri(a: V, b: V, c: V, out: V, color: V) {
    let n = norm(cross(sub(b, a), sub(c, a)));
    if (dot(n, out) < 0) {
      [b, c] = [c, b];
      n = mul(n, -1);
    }
    this.tris.push({ p: [a, b, c], n, c: color });
  }

  quad(a: V, b: V, c: V, d: V, out: V, color: V) {
    this.tri(a, b, c, out, color);
    this.tri(a, c, d, out, color);
  }

  mesh(): Mesh {
    const groups = new Map<string, V[]>();
    const key = (p: V) => p.map((x) => Math.round(x * 1e4)).join(",");
    for (const t of this.tris) {
      for (const p of t.p) {
        const list = groups.get(key(p)) ?? [];
        if (!list.some((n) => dot(n, t.n) > 0.999)) list.push(t.n);
        groups.set(key(p), list);
      }
    }
    const mitre = new Map<string, V>();
    for (const [k, ns] of groups) mitre.set(k, solveMitre(ns));
    const count = this.tris.length * 3;
    const positions = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const hull = new Float32Array(count * 3);
    this.tris.forEach((t, i) => {
      t.p.forEach((p, k) => {
        const o = (i * 3 + k) * 3;
        positions.set(p, o);
        normals.set(t.n, o);
        colors.set(t.c, o);
        hull.set(mitre.get(key(p))!, o);
      });
    });
    return { positions, normals, colors, hull, count };
  }
}

function solveMitre(ns: V[]): V {
  if (ns.length === 1) return ns[0];
  if (ns.length === 2) return mul(add(ns[0], ns[1]), 1 / (1 + dot(ns[0], ns[1])));
  const m = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const r: V = [0, 0, 0];
  for (const n of ns) {
    for (let i = 0; i < 3; i++) {
      r[i] += n[i];
      for (let j = 0; j < 3; j++) m[i * 3 + j] += n[i] * n[j];
    }
  }
  const det =
    m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
  const avg = norm(ns.reduce(add));
  if (Math.abs(det) < 1e-6) return avg;
  const inv = [
    m[4] * m[8] - m[5] * m[7], m[2] * m[7] - m[1] * m[8], m[1] * m[5] - m[2] * m[4],
    m[5] * m[6] - m[3] * m[8], m[0] * m[8] - m[2] * m[6], m[2] * m[3] - m[0] * m[5],
    m[3] * m[7] - m[4] * m[6], m[1] * m[6] - m[0] * m[7], m[0] * m[4] - m[1] * m[3],
  ].map((x) => x / det);
  const d: V = [0, 1, 2].map((i) => inv[i * 3] * r[0] + inv[i * 3 + 1] * r[1] + inv[i * 3 + 2] * r[2]) as V;
  const len = Math.hypot(...d);
  return len > 3.5 ? mul(d, 3.5 / len) : d;
}

export function merge(...meshes: Mesh[]): Mesh {
  const join = (pick: (m: Mesh) => Float32Array) => {
    const out = new Float32Array(meshes.reduce((n, m) => n + pick(m).length, 0));
    let o = 0;
    for (const m of meshes) {
      out.set(pick(m), o);
      o += pick(m).length;
    }
    return out;
  };
  return {
    positions: join((m) => m.positions),
    normals: join((m) => m.normals),
    colors: join((m) => m.colors),
    hull: join((m) => m.hull),
    count: meshes.reduce((n, m) => n + m.count, 0),
  };
}

export function ringMesh(opts: { segments: number; bands: [number, PaletteName, number][]; thickness: number }) {
  const soup = new Soup();
  const h = opts.thickness / 2;
  const up: V = [0, 1, 0];
  const down: V = [0, -1, 0];
  const at = (i: number, r: number, y: number): V => {
    const a = (i / opts.segments) * Math.PI * 2;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  };
  const radii = opts.bands.map((b) => b[0]);
  const inner = radii[0];
  const outer = radii[radii.length - 1];
  for (let i = 0; i < opts.segments; i++) {
    const j = i + 1;
    const mid = at(i + 0.5, 1, 0);
    const jitter = 0.93 + 0.12 * hash(i * 3.1, 7.7, i * 0.37);
    for (let b = 0; b < opts.bands.length - 1; b++) {
      const [r0, color, k] = opts.bands[b];
      const r1 = opts.bands[b + 1][0];
      const c = shade(rgb(color), k * jitter);
      soup.quad(at(i, r0, h), at(j, r0, h), at(j, r1, h), at(i, r1, h), up, c);
      soup.quad(at(i, r0, -h), at(j, r0, -h), at(j, r1, -h), at(i, r1, -h), down, shade(c, 0.92));
    }
    const edge = shade(rgb(opts.bands[opts.bands.length - 2][1]), 0.8 * jitter);
    soup.quad(at(i, outer, h), at(j, outer, h), at(j, outer, -h), at(i, outer, -h), mid, edge);
    soup.quad(at(i, inner, h), at(j, inner, h), at(j, inner, -h), at(i, inner, -h), mul(mid, -1), edge);
  }
  return soup.mesh();
}

export function shardsMesh(shards: { lat: number; lon: number; len: number; width: number; twist: number }[], color: PaletteName) {
  const soup = new Soup();
  for (const s of shards) {
    const axis = spot(s.lat, s.lon, 0).dir;
    const t1 = norm(cross(axis, Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const t2 = cross(axis, t1);
    const base = [0, 1, 2, 3].map((k) => {
      const a = s.twist + (k * Math.PI) / 2;
      return add(mul(axis, 0.75), add(mul(t1, Math.cos(a) * s.width), mul(t2, Math.sin(a) * s.width)));
    });
    const tip = mul(axis, 1 + s.len);
    for (let k = 0; k < 4; k++) {
      const n = (k + 1) % 4;
      const out = sub(add(base[k], base[n]), mul(axis, 2 * dot(base[k], axis)));
      soup.tri(base[k], base[n], tip, out, shade(rgb(color), k % 2 ? 1 : 0.82));
    }
    soup.quad(base[0], base[1], base[2], base[3], mul(axis, -1), shade(rgb(color), 0.6));
  }
  return soup.mesh();
}

export const ringPlanetMesh = () =>
  buildRock({
    detail: 2,
    bumps: 0.035,
    craters: [],
    base: rgb("lagoon"),
    floor: rgb("lagoon"),
    paint: (dir) => {
      const band = Math.floor((dir[1] + 1) * 4.2 + 0.6 * Math.sin(dir[0] * 3 + dir[2] * 2));
      return band % 3 === 0 ? rgb("lagoon-deep") : band % 3 === 1 ? rgb("lagoon") : rgb("seafoam");
    },
  });

export const ringBandsMesh = () =>
  ringMesh({
    segments: 30,
    thickness: 0.07,
    bands: [
      [1.38, "seafoam", 1],
      [1.66, "lagoon", 1.05],
      [1.74, "seafoam", 0.9],
      [2.02, "seafoam", 0.9],
    ],
  });

export const berryPlanetMesh = () =>
  merge(
    buildRock({
      detail: 1,
      bumps: 0.32,
      craters: [],
      base: rgb(berryPlanet.base),
      floor: rgb(berryPlanet.base),
      paint: (dir) => {
        const k = hash(dir[0] * 5, dir[1] * 5, dir[2] * 5);
        return k < 0.2 ? rgb(berryPlanet.deep) : k < 0.75 ? rgb(berryPlanet.base) : rgb(berryPlanet.light);
      },
    }),
    shardsMesh(
      [
        { lat: 0.8, lon: -0.4, len: 0.5, width: 0.24, twist: 0.3 },
        { lat: -0.25, lon: 1.0, len: 0.4, width: 0.22, twist: 1.1 },
        { lat: -0.7, lon: -1.4, len: 0.36, width: 0.2, twist: 0.7 },
        { lat: 0.2, lon: 2.6, len: 0.45, width: 0.22, twist: 0.2 },
      ],
      berryPlanet.shard,
    ),
  );

export const berryMoonletMesh = () =>
  buildRock({ detail: 0, bumps: 0.3, craters: [], base: rgb(berryPlanet.moonlet), floor: rgb(berryPlanet.moonlet) });

export const BULBS = 12;
export const CHASE = 3;

function bulbs(pick: (i: number) => boolean, radius: number, size: number, color: PaletteName) {
  const soup = new Soup();
  for (let i = 0; i < BULBS; i++) {
    if (!pick(i)) continue;
    const a = (i / BULBS) * Math.PI * 2;
    const c: V = [Math.cos(a) * radius, 0, Math.sin(a) * radius];
    const axes: V[] = [
      [size, 0, 0],
      [0, size, 0],
      [0, 0, size],
    ];
    for (const sx of [1, -1])
      for (const sy of [1, -1])
        for (const sz of [1, -1]) {
          const p = [mul(axes[0], sx), mul(axes[1], sy), mul(axes[2], sz)].map((d) => add(c, d)) as [V, V, V];
          soup.tri(p[0], p[1], p[2], [sx, sy, sz], shade(rgb(color), sy > 0 ? 1 : 0.8));
        }
  }
  return soup.mesh();
}

export const berryBeltMesh = () =>
  merge(
    ringMesh({ segments: BULBS * 2, thickness: 0.12, bands: [[0.98, berryPlanet.belt, 1], [1.2, berryPlanet.belt, 1]] }),
    bulbs(() => true, 1.24, 0.1, berryPlanet.bulb),
  );

export const berryLitMesh = (phase: number) => bulbs((i) => i % CHASE === phase, 1.25, 0.15, berryPlanet.lit);
