import type { PaletteName } from "../../palette";

export const POSTCARD_TEXT = {
  name: "Postcard",
  blurb: "From very far away. The picture is nice. The message is not.",
  mail: "Something came in the mail. A postcard.",
  message: "I MOVED. DON'T.",
  door: "Left the door open. Still don't.",
  stamp: "FAR POST",
};

export const HUSH: Record<"ground" | "ground-lo" | "ground-hi" | "ring" | "ring-lo" | "moon" | "moonlet" | "sky", PaletteName | string> = {
  ground: "#d9875c",
  "ground-lo": "#a85a37",
  "ground-hi": "#e8a27a",
  ring: "seafoam",
  "ring-lo": "lagoon",
  moon: "moonlit",
  moonlet: "crystal",
  sky: "night",
};

export interface Facet {
  points: [number, number][];
  shade: number;
  z: number;
}

const PHI = (1 + Math.sqrt(5)) / 2;
const BASE: [number, number, number][] = [
  [-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0],
  [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI],
  [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1],
];
const FACES: [number, number, number][] = [
  [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
  [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
  [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
  [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
];

type V = [number, number, number];
const norm = (v: V): V => {
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
};
const mid = (a: V, b: V) => norm([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);

function sphere(): [V, V, V][] {
  let tris: [V, V, V][] = FACES.map(([a, b, c]) => [norm(BASE[a]), norm(BASE[b]), norm(BASE[c])]);
  const next: [V, V, V][] = [];
  for (const [a, b, c] of tris) {
    const ab = mid(a, b);
    const bc = mid(b, c);
    const ca = mid(c, a);
    next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
  }
  tris = next;
  return tris;
}

const tilt = (v: V, a: number): V => [v[0], v[1] * Math.cos(a) - v[2] * Math.sin(a), v[1] * Math.sin(a) + v[2] * Math.cos(a)];
const spin = (v: V, a: number): V => [v[0] * Math.cos(a) + v[2] * Math.sin(a), v[1], -v[0] * Math.sin(a) + v[2] * Math.cos(a)];

export function planetFacets(cx: number, cy: number, r: number, light: V = norm([-0.6, 0.55, 0.6])): Facet[] {
  const out: Facet[] = [];
  for (const tri of sphere()) {
    const t = tri.map((v) => tilt(spin(v, 0.4), 0.25)) as [V, V, V];
    const n = norm([(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3, (t[0][2] + t[1][2] + t[2][2]) / 3]);
    if (n[2] <= 0) continue;
    const lit = Math.max(0, n[0] * light[0] + n[1] * light[1] + n[2] * light[2]);
    out.push({ points: t.map((v) => [cx + v[0] * r, cy - v[1] * r] as [number, number]), shade: lit, z: n[2] });
  }
  return out.sort((a, b) => a.z - b.z);
}

export function ringBand(cx: number, cy: number, inner: number, outer: number, squash: number, angle: number, half: "back" | "front", n = 28) {
  const quads: [number, number][][] = [];
  const from = half === "back" ? Math.PI : 0;
  for (let i = 0; i < n; i++) {
    const a0 = from + (i / n) * Math.PI;
    const a1 = from + ((i + 1) / n) * Math.PI;
    const p = (a: number, r: number): [number, number] => {
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r * squash;
      return [cx + x * Math.cos(angle) - y * Math.sin(angle), cy + x * Math.sin(angle) + y * Math.cos(angle)];
    };
    quads.push([p(a0, inner), p(a0, outer), p(a1, outer), p(a1, inner)]);
  }
  return quads;
}
