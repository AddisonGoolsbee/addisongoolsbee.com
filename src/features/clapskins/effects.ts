import type { RampId, ShapeId } from "./shapes";

export type Emit = "fountain" | "ring" | "sides" | "rain" | "jet" | "spill" | "implode";
export type Face = "travel" | "upright" | "spin";

export interface EffectDef {
  shapes: ShapeId[];
  ramps: RampId[];
  pool: number;
  count: number;
  size: [number, number];
  speed: [number, number];
  emit: Emit;
  spread: number;
  gravity: number;
  drag: number;
  radius: number;
  restitution: number;
  friction: number;
  life: [number, number];
  face: Face;
  spin: number;
  tumble: number;
  stretch: number;
  sway: number;
  curl: number;
  grow: boolean;
  pulse: number;
  blink: number;
  swell: number;
  pop: boolean;
  perch: boolean;
  keep: boolean;
  glint: number;
}

export const deg = (d: number) => (d * Math.PI) / 180;

const BASE: EffectDef = {
  shapes: ["dot"],
  ramps: ["gold"],
  pool: 240,
  count: 12,
  size: [6, 10],
  speed: [320, 720],
  emit: "fountain",
  spread: deg(120),
  gravity: 0.6,
  drag: 1.4,
  radius: 4,
  restitution: 0.35,
  friction: 0.3,
  life: [1.2, 2],
  face: "spin",
  spin: 4,
  tumble: 0,
  stretch: 0,
  sway: 0,
  curl: 0,
  grow: false,
  pulse: 0,
  blink: 0,
  swell: 0,
  pop: false,
  perch: false,
  keep: false,
  glint: 0,
};

export const fx = (o: Partial<EffectDef>): EffectDef => ({ ...BASE, ...o });
