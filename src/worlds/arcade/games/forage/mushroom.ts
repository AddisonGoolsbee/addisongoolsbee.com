import { Color, type BufferGeometry } from "three";
import { lathe, Mesher, mix, shade, type Ring, type V3 } from "./mesher";
import { mulberry, range, type Rng } from "./rng";
import { CAP_HEX, type Traits } from "./traits";

export const PART = { cap: 0, under: 1, stem: 2, ring: 3, spot: 4, base: 5 } as const;

export interface MushroomModel {
  geometry: BufferGeometry;
  base: Float32Array;
  parts: Float32Array;
  radius: number;
  height: number;
}

type Detail = "field" | "inspect";

const STEMS: Record<Traits["stem"], { h: number; rows: [number, number][] }> = {
  slender: { h: 1.3, rows: [[0, 0.17], [0.06, 0.15], [0.4, 0.13], [0.8, 0.12], [1, 0.115]] },
  stout: { h: 0.82, rows: [[0, 0.3], [0.12, 0.34], [0.5, 0.33], [0.85, 0.29], [1, 0.27]] },
  bulb: { h: 1.18, rows: [[0, 0.2], [0.05, 0.31], [0.13, 0.34], [0.25, 0.25], [0.4, 0.16], [0.75, 0.13], [1, 0.12]] },
};

const JOIN: Record<Traits["shape"], number> = { dome: 0.2, bell: 0.55, flat: 0.04, funnel: -0.3, cone: 0.42 };

function capTop(shape: Traits["shape"], s: number): [number, number] {
  switch (shape) {
    case "dome": {
      const a = s * 1.66;
      return [Math.sin(a), 0.74 * Math.cos(a)];
    }
    case "bell":
      return [0.84 * Math.pow(s, 0.8) + 0.16 * Math.pow(s, 6), 1.1 * (1 - Math.pow(s, 2.4))];
    case "flat":
      return [s, 0.18 * (1 - s * s) + 0.09 * Math.exp(-Math.pow(s / 0.2, 2)) - 0.05 * Math.pow(s, 7)];
    case "funnel":
      return [s * (1 - 0.04 * Math.pow(s, 10)), 0.04 + 0.44 * Math.pow(s, 1.8)];
    case "cone":
      return [s, 1.4 * Math.pow(1 - s, 1.5)];
  }
}

const UNDER_HEX: Record<Traits["underside"], string> = { gills: "#f1e3c6", pores: "#d8c25e", teeth: "#efd8ae" };
const SPOT_HEX = "#fbf5e6";
const SPOT_ON_IVORY = "#a8865a";
const STEM_HEX = "#efe6d3";
const MOSS = ["#4f8a32", "#6aa53b", "#3f7228", "#86b84a"].map((h) => new Color(h));
const LEAVES = ["#b4602a", "#c98a2f", "#8c4a26", "#a33f24", "#d2a446", "#6e4a2a"].map((h) => new Color(h));

function stemRadius(rows: [number, number][], u: number) {
  for (let i = 1; i < rows.length; i++) {
    if (u <= rows[i][0]) {
      const [u0, r0] = rows[i - 1];
      const [u1, r1] = rows[i];
      return r0 + ((r1 - r0) * (u - u0)) / (u1 - u0);
    }
  }
  return rows[rows.length - 1][1];
}

export function leaf(m: Mesher, rng: Rng, cx: number, cy: number, cz: number, len: number, yaw: number, color: Color, part: number) {
  const w = len * range(rng, 0.3, 0.4);
  const fold = len * 0.07;
  const curl = len * range(rng, 0, 0.12);
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const p = (x: number, y: number, z: number): V3 => [cx + x * c - z * s, cy + y, cz + x * s + z * c];
  const rib = [p(-len / 2, curl, 0), p(-len / 6, fold, 0), p(len / 5, fold, 0), p(len / 2, curl * 0.6, 0)];
  const outline: [number, number][] = [[-len / 4, w / 2], [len / 8, w * 0.46], [len / 3, w * 0.24]];
  const left = outline.map(([x, z]) => p(x, 0.002, z));
  const right = outline.map(([x, z]) => p(x, 0.002, -z));
  const dark = shade(color, 0.78);
  const light = shade(color, 1.1);
  for (const side of [left, right]) {
    m.tri(rib[0], rib[1], side[0], dark, dark, light, part);
    m.tri(rib[1], side[1], side[0], dark, color, light, part);
    m.tri(rib[1], rib[2], side[1], dark, dark, color, part);
    m.tri(rib[2], side[2], side[1], dark, light, color, part);
    m.tri(rib[2], rib[3], side[2], dark, dark, light, part);
  }
}

function mossCushion(m: Mesher, rng: Rng, radius: number, segments: number) {
  const rings: Ring[] = [];
  const steps = 4;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * (Math.PI / 2);
    rings.push({ r: Math.sin(a) * radius, y: Math.cos(a) * radius * 0.32 - 0.02 * radius, color: MOSS[i % MOSS.length] });
  }
  const phase = rng() * 6;
  lathe(m, rings, segments, PART.base, (t, r) => 1 + 0.12 * Math.sin(3 * t + phase) * (r / radius) + 0.06 * Math.sin(7 * t));
  const sprigs = segments * 2;
  for (let i = 0; i < sprigs; i++) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * radius * 0.85;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    const y = radius * 0.3 * Math.sqrt(Math.max(0, 1 - (d / radius) ** 2));
    const h = radius * range(rng, 0.08, 0.18);
    const w = radius * 0.035;
    const c = MOSS[(i + 1) % MOSS.length];
    m.tri([x - w, y, z], [x + w, y, z + w], [x + range(rng, -w, w), y + h, z], shade(c, 0.8), c, shade(c, 1.25), PART.base);
  }
}

function leafPile(m: Mesher, rng: Rng, radius: number) {
  const count = 14;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 4 + rng();
    const d = range(rng, 0.25, 1) * radius;
    const yaw = a + range(rng, -0.6, 0.6);
    leaf(m, rng, Math.cos(a) * d, 0.003 * i - 0.01, Math.sin(a) * d, radius * range(rng, 0.5, 0.75), yaw, LEAVES[Math.floor(rng() * LEAVES.length)], PART.base);
  }
}

function barkChunk(m: Mesher, rng: Rng, radius: number, length: number) {
  const segments = 14;
  const bark = new Color("#5d3d27");
  const heart = new Color("#d1a46b");
  const moss = MOSS[1];
  const ring = (x: number, k: number): V3[] =>
    Array.from({ length: segments }, (_, i) => {
      const a = (i / segments) * Math.PI * 2;
      const r = radius * k * (1 + (i % 2 ? 0.06 : -0.03) + 0.04 * Math.sin(a * 3 + x * 5));
      return [x, Math.sin(a) * r - radius, Math.cos(a) * r];
    });
  const xs = [-length / 2, -length / 6, length / 6, length / 2];
  const rings = xs.map((x) => ring(x, 1 + range(rng, -0.04, 0.04)));
  for (let k = 0; k < rings.length - 1; k++) {
    for (let i = 0; i < segments; i++) {
      const j = (i + 1) % segments;
      const up = Math.sin(((i + 0.5) / segments) * Math.PI * 2);
      const c = up > 0.6 ? mix(bark, moss, 0.4 + 0.5 * rng()) : shade(bark, range(rng, 0.7, 1.15));
      m.quad(rings[k][i], rings[k + 1][i], rings[k + 1][j], rings[k][j], c, c, c, c, PART.base);
    }
  }
  for (const [x, list] of [[xs[0], rings[0]], [xs[3], rings[3]]] as const) {
    const inner = ring(x, 0.55);
    for (let i = 0; i < segments; i++) {
      const j = (i + 1) % segments;
      m.quad(list[i], list[j], inner[j], inner[i], shade(heart, 0.82), shade(heart, 0.82), heart, heart, PART.base);
      m.tri([x, -radius, 0], inner[i], inner[j], shade(heart, 1.08), heart, heart, PART.base);
    }
  }
}

function addBase(m: Mesher, traits: Traits, variant: number, R: number, fine: boolean) {
  const rng = mulberry(variant ^ 0xba5e);
  if (traits.substrate === "moss") mossCushion(m, rng, R * (fine ? 1.5 : 1.15), fine ? 16 : 8);
  else if (traits.substrate === "leaves") leafPile(m, rng, R * (fine ? 1.3 : 1));
  else barkChunk(m, rng, R * 0.62, R * 2.6);
}

export function buildBase(traits: Traits, variant: number, size: number) {
  const m = new Mesher();
  addBase(m, traits, variant, 0.34 * size, true);
  m.facets(mulberry(variant), 0.07);
  return m.build();
}

export function buildMushroom(traits: Traits, variant: number, size: number, detail: Detail, withBase: boolean): MushroomModel {
  const rng = mulberry(variant);
  const fine = detail === "inspect";
  const m = new Mesher();
  const R = 0.34 * size;
  const segs = fine ? 30 : 11;
  const capColor = new Color(CAP_HEX[traits.color]).offsetHSL(range(rng, -0.012, 0.012), range(rng, -0.05, 0.05), range(rng, -0.04, 0.04));

  const stem = STEMS[traits.stem];
  const h = stem.h * R * range(rng, 0.9, 1.1);
  const bendX = range(rng, -0.14, 0.14) * R;
  const bendZ = range(rng, -0.14, 0.14) * R;
  const bend = (y: number): [number, number] => [bendX * (y / h) ** 2, bendZ * (y / h) ** 2];
  const stemColor = mix(new Color(STEM_HEX), capColor, 0.12);
  const stemBase = mix(stemColor, new Color("#7a5a3a"), 0.45);
  const rows = fine ? 12 : 6;
  const stemRings: Ring[] = [{ r: 0, y: 0, color: shade(stemBase, 0.8) }];
  for (let i = 0; i <= rows; i++) {
    const u = i / rows;
    stemRings.push({ r: stemRadius(stem.rows, u) * R, y: u * h, color: mix(stemBase, stemColor, Math.min(1, u * 2.5)) });
  }
  const stemSegs = fine ? 16 : 7;
  lathe(
    m,
    stemRings,
    stemSegs,
    PART.stem,
    () => 1,
    (p) => {
      const [dx, dz] = bend(p[1]);
      return [p[0] + dx, p[1], p[2] + dz];
    },
  );

  if (traits.ring === "ringed") {
    const yr = h * 0.7;
    const inner = stemRadius(stem.rows, 0.7) * R * 0.97;
    const ringColor = new Color("#f4ecdb");
    const skirt: Ring[] = [
      { r: inner, y: yr + 0.03 * R, color: ringColor },
      { r: inner + 0.06 * R, y: yr + 0.01 * R, color: ringColor },
      { r: inner + 0.13 * R, y: yr - 0.05 * R, color: shade(ringColor, 0.92) },
      { r: inner + 0.16 * R, y: yr - 0.12 * R, color: shade(ringColor, 0.8) },
    ];
    const phase = rng() * 6;
    lathe(
      m,
      skirt,
      fine ? 24 : 9,
      PART.ring,
      (t, r) => 1 + (r > inner * 1.2 ? 0.08 * Math.sin(5 * t + phase) : 0),
      (p) => {
        const [dx, dz] = bend(yr);
        return [p[0] + dx, p[1], p[2] + dz];
      },
    );
  }

  const topR = stemRadius(stem.rows, 1) * R;
  const join = JOIN[traits.shape];
  const capSteps = fine ? 12 : 5;
  const top: Ring[] = [];
  for (let i = 0; i <= capSteps; i++) {
    const s = i / capSteps;
    const [r, y] = capTop(traits.shape, s);
    const tone = traits.shape === "funnel" ? 0.78 + 0.3 * s : 0.84 + 0.26 * s;
    top.push({ r: r * R, y: (y - join) * R, color: shade(capColor, i === 0 ? 0.78 : tone) });
  }
  const rim = top[top.length - 1];
  const thick = (traits.underside === "pores" ? 0.11 : 0.05) * R;
  const underColor = new Color(UNDER_HEX[traits.underside]);
  const under: Ring[] = [{ r: rim.r * 0.995, y: rim.y - thick, color: shade(underColor, 0.95) }];
  const underSteps = fine ? 8 : 3;
  for (let i = 1; i <= underSteps; i++) {
    const k = i / underSteps;
    const ease = traits.shape === "funnel" ? k : 1 - Math.pow(1 - k, 1.7);
    under.push({ r: rim.r + (topR * 1.02 - rim.r) * k, y: rim.y - thick + (0 - (rim.y - thick)) * ease, color: shade(underColor, 0.95 - 0.3 * k) });
  }
  const underY = (r: number) => {
    for (let i = 1; i < under.length; i++) {
      if (r >= under[i].r) {
        const a = under[i - 1];
        const b = under[i];
        return b.y + ((a.y - b.y) * (r - b.r)) / (a.r - b.r);
      }
    }
    return under[under.length - 1].y;
  };

  const tiltX = range(rng, -0.12, 0.12);
  const tiltZ = range(rng, -0.12, 0.12);
  const [bx, bz] = bend(h);
  const cx = Math.cos(tiltX);
  const sx = Math.sin(tiltX);
  const cz = Math.cos(tiltZ);
  const sz = Math.sin(tiltZ);
  const capMap = (p: V3): V3 => {
    const y1 = p[1] * cx - p[2] * sx;
    const z1 = p[1] * sx + p[2] * cx;
    const x2 = p[0] * cz - y1 * sz;
    const y2 = p[0] * sz + y1 * cz;
    return [x2 + bx, y2 + h, z1 + bz];
  };
  const p1 = rng() * 6;
  const p2 = rng() * 6;
  const wob = 0.05 + 0.04 * rng();
  const radial = (t: number, r: number) => 1 + (wob * Math.sin(2 * t + p1) + 0.03 * Math.sin(5 * t + p2)) * Math.pow(r / rim.r, 2);
  lathe(m, [...top, under[0]], segs, PART.cap, radial, capMap);
  lathe(m, under, segs, PART.under, radial, capMap);

  const onCap = (r: number, y: number, t: number): V3 => {
    const k = r * radial(t, r);
    return capMap([Math.cos(t) * k, y, Math.sin(t) * k]);
  };

  if (fine) {
    const r0 = topR * 1.3;
    const r1 = rim.r * 0.96;
    if (traits.underside === "gills") {
      const fins = 56;
      const gill = new Color(UNDER_HEX.gills);
      const edge = shade(gill, 0.78);
      const depth = (traits.shape === "flat" || traits.shape === "funnel" ? 0.07 : 0.1) * R;
      for (let f = 0; f < fins; f++) {
        const t = (f / fins) * Math.PI * 2;
        const start = f % 2 ? 0.45 : 0;
        const steps = 5;
        let prevTop: V3 | null = null;
        let prevBot: V3 | null = null;
        for (let j = 0; j <= steps; j++) {
          const u = start + ((1 - start) * j) / steps;
          const r = r0 + (r1 - r0) * u;
          const y = underY(r) - 0.003 * R;
          const d = depth * Math.pow(Math.sin(Math.PI * Math.min(0.98, Math.max(0.02, u))), 0.6) * (0.7 + 0.3 * (1 - start));
          const topP = onCap(r, y, t);
          const botP = onCap(r, y - d, t);
          if (prevTop && prevBot) m.quad(prevTop, topP, botP, prevBot, gill, gill, edge, edge, PART.under);
          prevTop = topP;
          prevBot = botP;
        }
      }
    } else if (traits.underside === "pores") {
      const count = 170;
      const hole = new Color("#6f5c1e");
      for (let i = 0; i < count; i++) {
        const u = Math.sqrt((i + 0.5) / count);
        const r = r0 + (r1 - r0) * u;
        const t = i * 2.39996;
        const y = underY(r) - 0.004 * R;
        const pr = 0.022 * R * (0.8 + 0.6 * u);
        const c = onCap(r, y, t);
        for (let k = 0; k < 5; k++) {
          const a0 = (k / 5) * Math.PI * 2;
          const a1 = ((k + 1) / 5) * Math.PI * 2;
          const pa = onCap(r + Math.cos(a0) * pr, y, t + (Math.sin(a0) * pr) / r);
          const pb = onCap(r + Math.cos(a1) * pr, y, t + (Math.sin(a1) * pr) / r);
          m.tri(c, pb, pa, shade(hole, 0.7), hole, hole, PART.under);
        }
      }
    } else {
      const count = 190;
      const tooth = new Color(UNDER_HEX.teeth);
      const tipC = new Color("#fff3dc");
      for (let i = 0; i < count; i++) {
        const u = Math.sqrt((i + 0.5) / count);
        const r = r0 + (r1 - r0) * u;
        const t = i * 2.39996;
        const y = underY(r) - 0.002 * R;
        const len = R * (0.07 + 0.08 * Math.sin(Math.PI * u)) * range(rng, 0.8, 1.2);
        const w = 0.026 * R;
        const tip = onCap(r, y - len, t);
        const corners = [0, 1, 2, 3].map((k) => onCap(r + Math.cos((k * Math.PI) / 2) * w, y, t + (Math.sin((k * Math.PI) / 2) * w) / r));
        for (let k = 0; k < 4; k++) m.tri(corners[k], corners[(k + 1) % 4], tip, tooth, tooth, tipC, PART.under);
      }
    }
  }

  if (traits.spots === "spotted") {
    const count = 7 + Math.floor(rng() * 7);
    const spotColor = new Color(traits.color === "ivory" ? SPOT_ON_IVORY : SPOT_HEX);
    const topAt = (s: number) => {
      const [r, y] = capTop(traits.shape, s);
      return [r * R, (y - join) * R] as const;
    };
    for (let i = 0; i < count; i++) {
      const s = range(rng, 0.14, 0.86);
      const t = rng() * Math.PI * 2;
      const [r, y] = topAt(s);
      const [r2, y2] = topAt(s + 0.02);
      const len = Math.hypot(r2 - r, y2 - y);
      const tr = (r2 - r) / len;
      const ty = (y2 - y) / len;
      const nr = -ty;
      const ny = tr;
      const rho = R * range(rng, 0.05, 0.095) * (fine ? 1 : 1.25);
      const lift = 0.012 * R;
      const centre = onCap(r + nr * lift * 2.2, y + ny * lift * 2.2, t);
      const sides = fine ? 7 : 5;
      const rimPts: V3[] = [];
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * Math.PI * 2 + rng() * 0.4;
        const along = Math.cos(a) * rho * range(rng, 0.8, 1.15);
        const across = Math.sin(a) * rho * range(rng, 0.8, 1.15);
        rimPts.push(onCap(r + along * tr + nr * lift, y + along * ty + ny * lift, t + across / Math.max(r, 0.05 * R)));
      }
      for (let k = 0; k < sides; k++) m.tri(centre, rimPts[(k + 1) % sides], rimPts[k], spotColor, shade(spotColor, 0.93), shade(spotColor, 0.93), PART.spot);
    }
  }

  if (withBase) addBase(m, traits, variant, R, fine);

  m.facets(rng, fine ? 0.07 : 0.1);
  const geometry = m.build();
  const base = Float32Array.from(m.col);
  const parts = Float32Array.from(m.part);
  const height = h + (capTop(traits.shape, 0)[1] - join) * R;
  return { geometry, base, parts, radius: R, height };
}
