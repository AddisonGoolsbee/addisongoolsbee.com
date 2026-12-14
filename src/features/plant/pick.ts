import type { V } from "../moon/mesh";
import type { Hit, Part } from "./mesh";

export interface View {
  x: number;
  y: number;
  tilt: number;
  fit: number;
}

export const toScreen = (view: View, p: V): [number, number] => [view.x + p[0] * view.fit, view.y - (p[1] - view.tilt * p[2]) * view.fit];

const RANK: Record<Part, number> = { bird: 0, flower: 1, leaf: 2, branch: 3, stem: 4 };

function distance(px: number, py: number, a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / len)) : 0;
  return Math.hypot(px - a[0] - dx * t, py - a[1] - dy * t);
}

export function pick(hits: readonly Hit[], view: View, x: number, y: number): Hit | null {
  let best: Hit | null = null;
  let score = Infinity;
  for (const hit of hits) {
    const pts = hit.pts.map((p) => toScreen(view, p));
    let d = Infinity;
    if (pts.length === 1) d = Math.hypot(x - pts[0][0], y - pts[0][1]);
    for (let i = 0; i + 1 < pts.length; i++) d = Math.min(d, distance(x, y, pts[i], pts[i + 1]));
    const r = hit.r * view.fit;
    if (d > r) continue;
    const s = RANK[hit.part] + d / r;
    if (s < score) {
      score = s;
      best = hit;
    }
  }
  return best;
}

export const center = (view: View, hit: Hit) => toScreen(view, hit.pts[Math.floor(hit.pts.length / 2)]);
