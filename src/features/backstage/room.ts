import type { JSX } from "solid-js";
import type { Rect } from "./layers";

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
