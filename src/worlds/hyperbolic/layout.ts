import { Vector3 } from "three";
import { KLEIN, TILE } from "../../engine/hyper/tiling";

export const R = 5;
export const SIGHT = 4.6;
export const WALL = { height: 2.8, thick: 0.22 };
export const DOOR = { width: 1.3, height: 2.3 };
export const POST = 0.22;
export const M = KLEIN.mid * R;

export const along = (metres: number) => (Math.tanh(metres / R) / Math.cosh(TILE.mid)) * R;

export const ENTRANCE = {
  origin: new Vector3(4.5, 0, 16),
  forward: new Vector3(0, 0, 1),
  edge: 2,
};

export type EdgeKind = "door" | "open" | "solid" | "portal" | "window";

export const hashKey = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
};

export function edgeKind(a: string, b: string): EdgeKind {
  const r = hashKey(a < b ? `${a}|${b}` : `${b}|${a}`);
  return r < 0.55 ? "door" : r < 0.8 ? "open" : "solid";
}
