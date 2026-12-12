import { Vector3 } from "three";

export const DESK = { w: 84, d: 46, top: 0, thick: 2.4 };
export const G_MAX = 9.8;
export const G_MIN = 1;

export const MONITOR = { x: -2, z: -17, w: 44, h: 26, bottom: 12, thick: 1.6 };
export const SCREEN = { x: MONITOR.x, y: MONITOR.bottom + MONITOR.h / 2, z: MONITOR.z + MONITOR.thick / 2 + 0.05, w: MONITOR.w - 2.4, h: MONITOR.h - 2.4 };

export const PAD = { x: 24, z: 7, w: 26, d: 22, h: 0.3 };
export const MOUSE = { w: 6.6, h: 3.4, l: 11, mass: 110 };
export const TRAVEL = { x: (PAD.w - MOUSE.w) / 2, z: (PAD.d - MOUSE.l) / 2 };

export const KEYS = { x: -6, z: 5, cols: 14, rows: 5, pitch: 1.95, size: 1.7, base: 1, cap: 0.8 };
export const MUG = { x: -30, z: -5, r: 4.3, h: 9.5, wall: 0.5, coffee: 7.4, sides: 16 };
export const NOTES = { x: 12, z: -9, s: 7.6, h: 1.4 };
export const FLY = { x: 6, z: 12 };
export const LAMP = { x: 34, z: -15 };
export const SPAWN = { x: 18, z: 18, yaw: 0.55 };
export const CAMP = new Vector3(13, 0, 17);

export const FALL = -7;
export const CLIMB = { from: -1.6, out: 0.55, lip: 0.05, onto: 0.8 };
export const PRESS = 8;

export interface Ui {
  g: number;
  lamp: boolean;
  scroll: number;
  cursor: { u: number; v: number };
  drag: { from: { u: number; v: number }; slider: boolean } | null;
}

export const VIEW = { top: 0.19, bottom: 0.93 };
export const SLIDER = { u0: 0.2, u1: 0.8, v: 0.4, knob: 0.04 };
export const CHECK = { u: 0.2, v: 1.18, size: 0.045 };
export const ABOUT = 1.5;
export const SCROLL_MAX = 0.75;

export const shown = (v: number, scroll: number) => v - scroll > VIEW.top && v - scroll < VIEW.bottom;
export const knobU = (g: number) => SLIDER.u0 + ((g - G_MIN) / (G_MAX - G_MIN)) * (SLIDER.u1 - SLIDER.u0);
export const gAt = (u: number) => G_MIN + Math.min(1, Math.max(0, (u - SLIDER.u0) / (SLIDER.u1 - SLIDER.u0))) * (G_MAX - G_MIN);

export const onKnob = (ui: Ui, u: number, v: number) =>
  shown(SLIDER.v, ui.scroll) && Math.abs(u - knobU(ui.g)) < SLIDER.knob && Math.abs(v - (SLIDER.v - ui.scroll)) < 0.06;

export const onCheck = (ui: Ui, u: number, v: number) =>
  shown(CHECK.v, ui.scroll) && Math.abs(u - CHECK.u) < CHECK.size && Math.abs(v - (CHECK.v - ui.scroll)) < CHECK.size * 1.4;

export const cursorFor = (dx: number, dz: number) => ({
  u: Math.min(1, Math.max(0, 0.5 + dx / (2 * TRAVEL.x))),
  v: Math.min(1, Math.max(0, 0.5 + dz / (2 * TRAVEL.z))),
});

export function press(ui: Ui) {
  const { u, v } = ui.cursor;
  ui.drag = { from: { u, v }, slider: onKnob(ui, u, v) };
}

export function follow(ui: Ui) {
  if (ui.drag?.slider) ui.g = gAt(ui.cursor.u);
}

export function release(ui: Ui) {
  const d = ui.drag;
  ui.drag = null;
  if (!d || d.slider) return null;
  const moved = Math.hypot(ui.cursor.u - d.from.u, ui.cursor.v - d.from.v);
  if (moved < 0.03 && onCheck(ui, d.from.u, d.from.v)) {
    ui.lamp = !ui.lamp;
    return "lamp" as const;
  }
  return null;
}
