import type { EffectId, SoundId } from "./choice";
import { RAMPS, SHAPES, type RampId, type ShapeId, type Tri } from "./shapes";

export interface Part {
  shape: ShapeId;
  ramp: RampId;
  at?: [number, number];
  scale?: number;
  turn?: number;
}

export const SOUND_ICONS: Record<SoundId, Part[]> = {
  clap: [
    { shape: "palms", ramp: "ivory", at: [0, 0.25], scale: 0.85 },
    { shape: "burst", ramp: "gold", at: [0, 0.2], scale: 0.85 },
  ],
  stadium: [
    { shape: "bowl", ramp: "teal", at: [0, 0.35] },
    { shape: "pennant", ramp: "berry", at: [0, 0.35] },
  ],
  snap: [{ shape: "sparkle", ramp: "gold", at: [-0.1, -0.05], scale: 0.95 }],
  block: [
    { shape: "block", ramp: "wood", at: [0, 0.05] },
    { shape: "slot", ramp: "wood", at: [0, 0.05] },
  ],
  bubble: [
    { shape: "bubble", ramp: "crystal", at: [-0.15, 0.15], scale: 0.95 },
    { shape: "bubble", ramp: "sea", at: [0.85, -0.85], scale: 0.35 },
  ],
  bell: [{ shape: "bell", ramp: "gold", at: [0, -0.05], scale: 1.05 }],
  crowd: [
    { shape: "shoulders", ramp: "teal", at: [0, 0.2] },
    { shape: "heads", ramp: "ivory", at: [0, 0.2] },
  ],
};

export const EFFECT_ICONS: Record<EffectId, Part[]> = {
  confetti: [{ shape: "confetti", ramp: "confetti", scale: 1.05 }],
  sparks: [
    { shape: "spark", ramp: "ember", at: [0.55, -0.4], scale: 0.6, turn: -0.75 },
    { shape: "spark", ramp: "ember", at: [-0.35, 0.75], scale: 0.42, turn: -0.35 },
    { shape: "spark", ramp: "gold", at: [0.9, 0.7], scale: 0.32, turn: -1.3 },
  ],
  petals: [
    { shape: "petal", ramp: "pink", at: [-0.3, -0.25], scale: 0.95, turn: -0.6 },
    { shape: "bloom", ramp: "blush", at: [0.55, 0.7], scale: 0.62, turn: 0.5 },
  ],
  stars: [
    { shape: "star", ramp: "gold", at: [-0.15, -0.1], scale: 1.05 },
    { shape: "star", ramp: "ivory", at: [0.95, 0.95], scale: 0.4, turn: 0.3 },
  ],
  bubbles: [
    { shape: "bubble", ramp: "sea", at: [-0.3, 0.25], scale: 0.85 },
    { shape: "bubble", ramp: "plum", at: [0.75, -0.65], scale: 0.5 },
  ],
  shards: [
    { shape: "wedge", ramp: "glass", at: [-0.25, -0.2], scale: 0.95, turn: -0.3 },
    { shape: "sliver", ramp: "crystal", at: [0.55, 0.85], scale: 0.62, turn: -0.5 },
  ],
  notes: [{ shape: "quaver", ramp: "teal", at: [0, 0.05], scale: 1.05 }],
};

export interface Facet {
  points: string;
  fill: string;
}

const css = ([r, g, b]: [number, number, number]) => `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)})`;

export function facets(parts: readonly Part[]): Facet[] {
  return parts.flatMap((p) => {
    const [ox, oy] = p.at ?? [0, 0];
    const s = p.scale ?? 1;
    const c = Math.cos(p.turn ?? 0);
    const n = Math.sin(p.turn ?? 0);
    const ramp = RAMPS[p.ramp];
    const pt = (x: number, y: number) => `${(ox + (c * x - n * y) * s).toFixed(3)},${(oy + (n * x + c * y) * s).toFixed(3)}`;
    return (SHAPES[p.shape] as Tri[]).map((t) => ({ points: `${pt(t[0], t[1])} ${pt(t[2], t[3])} ${pt(t[4], t[5])}`, fill: css(ramp[t[6]]) }));
  });
}
