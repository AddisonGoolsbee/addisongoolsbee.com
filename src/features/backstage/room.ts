import type { JSX } from "solid-js";
import type { Rect } from "./layers";
import type { Metrics } from "./spring";

export const mirror = (r: Rect, width: number): Rect => ({ x: width - r.x - r.w, y: r.y, w: r.w, h: r.h });

export const depth = (px: number, scaled = true) =>
  scaled ? `translateZ(calc(var(--bs-s, 1) * ${px.toFixed(1)}px))` : `translateZ(${px.toFixed(1)}px)`;

export const at = (r: Rect, z: number, scaled = true): JSX.CSSProperties => ({
  left: `${r.x}px`,
  top: `${r.y}px`,
  width: `${r.w}px`,
  height: `${r.h}px`,
  transform: depth(z, scaled),
});

export const scaleAt = (m: Metrics, z: number) => m.perspective / (m.perspective - z);

export function standing(m: Metrics, screenX: number, screenW: number, h: number, z: number): Rect {
  const s = scaleAt(m, z);
  const w = screenW / s;
  const x = m.width / 2 + (screenX - m.width / 2) / s;
  return { x, y: m.height - h, w, h };
}
