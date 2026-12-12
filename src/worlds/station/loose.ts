import type { Body } from "../../engine/physics3d";
import type { Jug } from "../../engine/props/jug";

export interface Loose {
  key: string;
  body: Body;
  jug?: Jug;
  live(): boolean;
}

const r3 = (n: number) => +n.toFixed(3);

export function restoreLoose(list: Loose[], saved: Record<string, number[]>) {
  for (const l of list) {
    const s = saved[l.key];
    if (!s) continue;
    l.body.position.set(s[0], s[1], s[2]);
    l.body.quaternion.set(s[3], s[4], s[5], s[6]).normalize();
    l.body.velocity.set(0, 0, 0);
    l.body.angular.set(0, 0, 0);
    if (l.jug && s.length > 7) l.jug.fill = s[7];
  }
}

export function snapLoose(list: Loose[]) {
  const out: Record<string, number[]> = {};
  for (const l of list) {
    if (!l.live()) continue;
    const p = l.body.position;
    const q = l.body.quaternion;
    out[l.key] = [p.x, p.y, p.z, q.x, q.y, q.z, q.w, ...(l.jug ? [l.jug.fill] : [])].map(r3);
  }
  return out;
}
