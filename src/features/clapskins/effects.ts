import type { SkinEffect } from "./choice";
import type { RampId, ShapeId } from "./shapes";

export type Kind = "spark" | "petal" | "star" | "bubble" | "shard" | "note";

export interface EffectDef {
  kind: Kind;
  shapes: ShapeId[];
  ramps: RampId[];
  pool: number;
  count: number;
  size: [number, number];
  speed: [number, number];
  spread: number;
  gravity: number;
  drag: number;
  radius: number;
  restitution: number;
  friction: number;
  life: [number, number];
  spin: number;
  tumble: number;
  glint?: number;
}

const deg = (d: number) => (d * Math.PI) / 180;

export const EFFECT_DEFS: Record<SkinEffect, EffectDef> = {
  sparks: { kind: "spark", shapes: ["spark"], ramps: ["ember", "gold"], pool: 360, count: 22, size: [4, 7], speed: [520, 1050], spread: deg(150), gravity: 0.55, drag: 1.1, radius: 3, restitution: 0.55, friction: 0.1, life: [0.45, 0.85], spin: 0, tumble: 0 },
  petals: { kind: "petal", shapes: ["petal", "bloom"], ramps: ["pink", "blush", "ivory"], pool: 420, count: 11, size: [7, 11], speed: [280, 560], spread: deg(120), gravity: 0.16, drag: 2.6, radius: 4, restitution: 0.1, friction: 0.6, life: [7, 9], spin: 2.4, tumble: 5 },
  stars: { kind: "star", shapes: ["star"], ramps: ["gold", "ember", "ivory"], pool: 300, count: 13, size: [9, 15], speed: [420, 820], spread: deg(110), gravity: 0.7, drag: 1.4, radius: 5, restitution: 0.4, friction: 0.3, life: [1.3, 2], spin: 7, tumble: 0 },
  bubbles: { kind: "bubble", shapes: ["bubble", "pop"], ramps: ["crystal", "sea", "plum"], pool: 260, count: 9, size: [8, 16], speed: [260, 560], spread: deg(130), gravity: -0.04, drag: 2.4, radius: 7, restitution: 0.6, friction: 0.05, life: [0.6, 1.7], spin: 0.6, tumble: 0 },
  shards: { kind: "shard", shapes: ["sliver", "wedge", "pane"], ramps: ["glass", "crystal", "sea"], pool: 320, count: 16, size: [8, 14], speed: [480, 960], spread: deg(140), gravity: 1, drag: 0.6, radius: 3, restitution: 0.45, friction: 0.35, life: [2.2, 2.8], spin: 14, tumble: 16, glint: 0.7 },
  notes: { kind: "note", shapes: ["quaver", "pair"], ramps: ["ivory", "teal", "gold", "plum"], pool: 200, count: 6, size: [10, 15], speed: [320, 560], spread: deg(100), gravity: -0.12, drag: 2.1, radius: 6, restitution: 0.3, friction: 0.2, life: [1.6, 2.4], spin: 0, tumble: 0 },
};
