import type { Rand } from "../../engine/sound/scale";
import { hz } from "../../engine/sound/scale";
import type { Voices } from "../../engine/sound/voices";
import { deg, fx, type EffectDef } from "./effects";
import type { SkinId } from "./choice";
import { RAINBOW } from "./shapes";

export interface Voice {
  rate?: number;
  gain?: number;
  hits?: number[];
  crowd?: number;
  filter?: [BiquadFilterType, number, number?];
  echo?: [number, number];
  reverse?: boolean;
  accent?: (v: Voices, t: number, r: Rand) => number;
}

export interface Look {
  id: SkinId;
  fx: EffectDef | "confetti";
  voice: Voice;
}

const step = (r: Rand, steps: readonly number[]) => hz(steps[Math.floor(r() * steps.length) % steps.length]);

const LIST: readonly Look[] = [
  { id: "confetti", fx: "confetti", voice: {} },
  {
    id: "sparks",
    fx: fx({ shapes: ["spark"], ramps: ["ember", "gold"], pool: 300, count: 20, size: [4, 7], speed: [520, 1050], spread: deg(150), gravity: 0.55, drag: 1.1, radius: 3, restitution: 0.55, friction: 0.1, life: [0.45, 0.85], face: "travel", spin: 0, stretch: 280 }),
    voice: { rate: 1.12, accent: (v, t, r) => v.noise(t, "highpass", 5200 + r() * 800, 0.8, 0.05, 0.09) },
  },
  {
    id: "petals",
    fx: fx({ shapes: ["petal", "bloom"], ramps: ["pink", "blush", "ivory"], pool: 300, count: 11, size: [7, 11], speed: [280, 560], gravity: 0.16, drag: 2.6, restitution: 0.1, friction: 0.6, life: [7, 9], spin: 2.4, tumble: 5, sway: 150, perch: true, keep: true }),
    voice: { rate: 0.94, filter: ["lowpass", 2600], accent: (v, t) => v.air(t, 900, 2400, 0.03, 0.28) },
  },
  {
    id: "stars",
    fx: fx({ shapes: ["star"], ramps: ["gold", "ember", "ivory"], pool: 240, count: 13, size: [9, 15], speed: [420, 820], spread: deg(110), gravity: 0.7, radius: 5, restitution: 0.4, life: [1.3, 2], spin: 7, grow: true, pulse: 0.22 }),
    voice: { accent: (v, t, r) => v.bell(t + 0.02, step(r, [15, 16, 17, 18, 19]), 0.07, 0.42) },
  },
  {
    id: "bubbles",
    fx: fx({ shapes: ["bubble"], ramps: ["crystal", "sea", "plum"], pool: 220, count: 9, size: [8, 16], speed: [260, 560], spread: deg(130), gravity: -0.04, drag: 2.4, radius: 7, restitution: 0.6, friction: 0.05, life: [0.6, 1.7], spin: 0.6, pop: true }),
    voice: {
      rate: 1.3,
      filter: ["highpass", 900],
      accent: (v, t, r) => {
        const f = 330 + r() * 160;
        v.glide(t, f, f * 2.8, 0.16, 0.065);
        return v.pluck(t + 0.05, f * 2.8, 0.04, 0.04, 0);
      },
    },
  },
  {
    id: "glass",
    fx: fx({ shapes: ["sliver", "wedge", "pane"], ramps: ["glass", "crystal", "sea"], pool: 260, count: 16, size: [8, 14], speed: [480, 960], spread: deg(140), gravity: 1, drag: 0.6, radius: 3, restitution: 0.45, friction: 0.35, life: [2.2, 2.8], spin: 14, tumble: 16, glint: 0.7, keep: true }),
    voice: { rate: 1.05, accent: (v, t, r) => Math.max(v.tick(t, 4200 + r() * 900, 0.08, 0.02), v.bell(t + 0.03, 3100 + r() * 600, 0.03, 0.3)) },
  },
  {
    id: "notes",
    fx: fx({ shapes: ["quaver", "pair"], ramps: ["ivory", "teal", "gold", "plum"], pool: 160, count: 6, size: [10, 15], speed: [320, 560], spread: deg(100), gravity: -0.12, drag: 2.1, radius: 6, restitution: 0.3, friction: 0.2, life: [1.6, 2.4], face: "upright", spin: 0, sway: 140, grow: true }),
    voice: { accent: (v, t, r) => v.pluck(t + 0.015, step(r, [10, 11, 12, 13, 14]), 0.09, 0.3, 0.4) },
  },
  {
    id: "hearts",
    fx: fx({ shapes: ["heart"], ramps: ["berry", "pink", "blush"], pool: 200, count: 8, size: [8, 13], speed: [220, 460], spread: deg(90), gravity: -0.14, drag: 2.2, radius: 6, life: [1.6, 2.4], face: "upright", sway: 90, grow: true, pulse: 0.3 }),
    voice: { rate: 0.88, hits: [0.16], filter: ["lowpass", 1900] },
  },
  {
    id: "fireworks",
    fx: fx({ shapes: ["dot", "spark"], ramps: RAINBOW, pool: 320, count: 24, size: [3, 6], speed: [380, 520], emit: "ring", gravity: 0.35, drag: 2.2, radius: 2, life: [0.8, 1.2], face: "travel", spin: 0, stretch: 200, blink: 30 }),
    voice: {
      rate: 0.9,
      accent: (v, t, r) => {
        v.knock(t, 62, 0.25, 0.18);
        let end = t;
        for (let i = 0; i < 5; i++) end = Math.max(end, v.tick(t + 0.18 + r() * 0.3, 2500 + r() * 2500, 0.04, 0.015));
        return end;
      },
    },
  },
  {
    id: "snow",
    fx: fx({ shapes: ["flake"], ramps: ["snow", "sky"], pool: 260, count: 12, size: [6, 11], speed: [20, 70], emit: "rain", spread: deg(30), gravity: 0.05, drag: 1.6, radius: 4, restitution: 0.05, friction: 0.8, life: [3.2, 4.4], spin: 1.2, sway: 70 }),
    voice: { rate: 0.82, filter: ["lowpass", 1700], accent: (v, t) => v.air(t, 3000, 1200, 0.03, 0.5) },
  },
  {
    id: "leaves",
    fx: fx({ shapes: ["leaf"], ramps: ["clay", "gold", "wood", "fire"], pool: 240, count: 9, size: [8, 12], speed: [260, 520], gravity: 0.2, drag: 2.4, restitution: 0.1, friction: 0.7, life: [6, 8], spin: 3, tumble: 6, sway: 170, perch: true, keep: true }),
    voice: { rate: 0.97, accent: (v, t) => v.noise(t + 0.02, "bandpass", 2400, 0.7, 0.07, 0.22, 900) },
  },
  {
    id: "coins",
    fx: fx({ shapes: ["coin"], ramps: ["gold"], pool: 220, count: 10, size: [7, 10], speed: [520, 900], spread: deg(70), gravity: 1.2, drag: 0.5, radius: 5, restitution: 0.5, friction: 0.4, life: [2.2, 3], spin: 0, tumble: 14, glint: 0.8, keep: true }),
    voice: { accent: (v, t, r) => Math.max(v.bell(t + 0.01, 2600 + r() * 200, 0.05, 0.25), v.bell(t + 0.08, 3500 + r() * 200, 0.04, 0.3)) },
  },
  {
    id: "gems",
    fx: fx({ shapes: ["gem"], ramps: ["crystal", "plum", "berry", "lime"], pool: 200, count: 9, size: [8, 12], speed: [420, 780], spread: deg(100), gravity: 0.9, drag: 0.8, radius: 5, restitution: 0.45, life: [1.8, 2.6], spin: 3, tumble: 9, glint: 0.9, keep: true }),
    voice: { rate: 1.06, accent: (v, t, r) => Math.max(v.bell(t + 0.02, step(r, [17, 19]), 0.05, 0.5), v.bell(t + 0.09, step(r, [20, 22]), 0.035, 0.5)) },
  },
  {
    id: "bolts",
    fx: fx({ shapes: ["bolt"], ramps: ["ember", "sky"], pool: 160, count: 8, size: [9, 14], speed: [700, 1100], emit: "ring", gravity: 0, drag: 4, radius: 4, life: [0.3, 0.5], face: "travel", spin: 0, blink: 60 }),
    voice: { rate: 1.2, filter: ["highpass", 1400], accent: (v, t) => v.noise(t, "bandpass", 3400, 2.5, 0.12, 0.12, 700) },
  },
  {
    id: "fireflies",
    fx: fx({ shapes: ["dot"], ramps: ["lime", "ember"], pool: 200, count: 8, size: [3, 5], speed: [60, 180], emit: "ring", gravity: -0.02, drag: 0.9, radius: 3, life: [3.5, 5], spin: 0, sway: 60, curl: 0.9, blink: 6 }),
    voice: { rate: 0.9, filter: ["lowpass", 1400], gain: 0.8, accent: (v, t, r) => v.pluck(t + 0.04, step(r, [17, 18, 19]), 0.025, 0.2, 0) },
  },
  {
    id: "galaxy",
    fx: fx({ shapes: ["dot", "twinkle"], ramps: ["night", "snow", "violet"], pool: 320, count: 22, size: [3, 6], speed: [120, 300], emit: "ring", gravity: 0, drag: 0.8, radius: 2, life: [1.4, 2], spin: 2, curl: 3.2, pulse: 0.3 }),
    voice: { echo: [0.09, 0.35], accent: (v, t) => v.glide(t, 900, 160, 0.06, 0.4) },
  },
  {
    id: "rain",
    fx: fx({ shapes: ["drop"], ramps: ["sea", "glass"], pool: 260, count: 14, size: [4, 7], speed: [380, 620], emit: "rain", spread: deg(8), gravity: 1.2, drag: 0.3, radius: 3, restitution: 0.1, friction: 0.9, life: [0.9, 1.3], face: "travel", spin: 0, stretch: 400 }),
    voice: {
      rate: 0.96,
      filter: ["lowpass", 3200],
      accent: (v, t, r) => {
        let end = t;
        for (let i = 0; i < 4; i++) end = Math.max(end, v.pluck(t + 0.05 + r() * 0.25, 900 + r() * 900, 0.03, 0.05, 0));
        return end;
      },
    },
  },
  {
    id: "pixels",
    fx: fx({ shapes: ["pixel"], ramps: RAINBOW, pool: 240, count: 14, size: [4, 6], speed: [420, 820], spread: deg(110), gravity: 1, drag: 0.6, radius: 4, restitution: 0.2, life: [1.2, 1.8], spin: 0 }),
    voice: { rate: 1.55, filter: ["bandpass", 2200, 1.5], accent: (v, t, r) => v.tick(t, step(r, [12, 14, 15]), 0.12, 0.05) },
  },
  {
    id: "feathers",
    fx: fx({ shapes: ["feather"], ramps: ["ivory", "silver", "snow"], pool: 200, count: 7, size: [9, 14], speed: [240, 460], gravity: 0.08, drag: 3, restitution: 0.05, friction: 0.8, life: [4.5, 6], spin: 1.4, tumble: 3, sway: 120, perch: true, keep: true }),
    voice: { rate: 0.8, filter: ["lowpass", 1200], gain: 0.8, accent: (v, t) => v.air(t, 600, 1800, 0.035, 0.45) },
  },
  {
    id: "clovers",
    fx: fx({ shapes: ["clover"], ramps: ["leaf", "lime"], pool: 200, count: 9, size: [7, 11], speed: [380, 700], spread: deg(100), gravity: 0.7, radius: 5, life: [1.5, 2.2], spin: 6, grow: true }),
    voice: { accent: (v, t, r) => Math.max(v.pluck(t + 0.01, step(r, [12, 14]), 0.06, 0.18), v.pluck(t + 0.07, step(r, [15, 17]), 0.05, 0.18)) },
  },
  {
    id: "moons",
    fx: fx({ shapes: ["moon"], ramps: ["ivory", "gold"], pool: 160, count: 8, size: [9, 14], speed: [260, 380], emit: "ring", gravity: 0.15, drag: 2.2, radius: 5, life: [1.4, 2], spin: 1.5, grow: true }),
    voice: { rate: 0.8, accent: (v, t, r) => v.bell(t + 0.02, step(r, [7, 9]), 0.06, 0.7) },
  },
  {
    id: "planets",
    fx: fx({ shapes: ["planet"], ramps: ["plum", "sea", "clay", "ember"], pool: 140, count: 6, size: [8, 13], speed: [300, 520], emit: "sides", spread: deg(40), gravity: 0.1, drag: 1.4, radius: 6, life: [1.8, 2.6], spin: 0.8, curl: 1.4, grow: true }),
    voice: { rate: 0.92, echo: [0.18, 0.45] },
  },
  {
    id: "balloons",
    fx: fx({ shapes: ["balloon"], ramps: ["berry", "ember", "crystal", "plum"], pool: 120, count: 5, size: [10, 15], speed: [160, 320], spread: deg(80), gravity: -0.3, drag: 1.8, radius: 8, restitution: 0.5, life: [1.8, 2.6], face: "upright", sway: 80, pop: true }),
    voice: { rate: 1.1, accent: (v, t, r) => Math.max(v.glide(t, 700 + r() * 200, 1500, 0.05, 0.12), v.noise(t + 0.03, "highpass", 2600, 0.7, 0.06, 0.05)) },
  },
  {
    id: "embers",
    fx: fx({ shapes: ["drop"], ramps: ["fire", "ember"], pool: 260, count: 14, size: [3, 6], speed: [120, 320], spread: deg(70), gravity: -0.25, drag: 1.2, radius: 3, life: [1.4, 2.2], face: "travel", spin: 0, sway: 110, blink: 18 }),
    voice: {
      rate: 0.9,
      filter: ["lowpass", 2200],
      accent: (v, t, r) => {
        let end = t;
        for (let i = 0; i < 6; i++) end = Math.max(end, v.tick(t + r() * 0.35, 1800 + r() * 3000, 0.035, 0.008));
        return end;
      },
    },
  },
  {
    id: "ribbons",
    fx: fx({ shapes: ["ribbon"], ramps: RAINBOW, pool: 200, count: 9, size: [9, 13], speed: [420, 760], spread: deg(120), gravity: 0.45, drag: 2, radius: 5, restitution: 0.1, friction: 0.7, life: [2, 2.8], spin: 4, tumble: 10, keep: true }),
    voice: { rate: 1.04, hits: [0.045, 0.09] },
  },
  {
    id: "sprinkles",
    fx: fx({ shapes: ["sprinkle"], ramps: RAINBOW, pool: 300, count: 22, size: [4, 6], speed: [420, 900], spread: deg(160), gravity: 1.2, drag: 0.8, radius: 2, restitution: 0.3, life: [1.6, 2.2], spin: 12 }),
    voice: { rate: 1.25, accent: (v, t, r) => Math.max(v.tick(t + 0.02, 5200, 0.04, 0.01), v.tick(t + 0.05 + r() * 0.02, 6100, 0.03, 0.01)) },
  },
  {
    id: "hoops",
    fx: fx({ shapes: ["hoop"], ramps: ["gold", "teal", "berry"], pool: 160, count: 7, size: [8, 12], speed: [360, 520], emit: "ring", gravity: 0.25, drag: 2, radius: 6, restitution: 0.6, life: [1.3, 1.8], spin: 0, tumble: 7, grow: true }),
    voice: { rate: 0.96, accent: (v, t, r) => v.bell(t + 0.01, step(r, [12, 13]), 0.06, 0.35) },
  },
  {
    id: "clouds",
    fx: fx({ shapes: ["puff"], ramps: ["snow", "silver"], pool: 120, count: 5, size: [10, 16], speed: [140, 260], emit: "sides", spread: deg(30), gravity: -0.05, drag: 1.6, radius: 8, life: [2, 2.8], face: "upright", sway: 30, grow: true }),
    voice: { rate: 0.85, filter: ["lowpass", 800], gain: 1.2, accent: (v, t) => v.air(t, 400, 900, 0.04, 0.6) },
  },
  {
    id: "plus",
    fx: fx({ shapes: ["plus"], ramps: ["lime", "crystal", "gold"], pool: 200, count: 10, size: [6, 9], speed: [380, 560], emit: "ring", gravity: 0.2, drag: 2.2, radius: 4, life: [1, 1.5], spin: 5, grow: true }),
    voice: { rate: 1.08, accent: (v, t) => Math.max(v.tick(t + 0.02, 2093, 0.08, 0.03), v.tick(t + 0.08, 2637, 0.08, 0.03)) },
  },
  {
    id: "chevrons",
    fx: fx({ shapes: ["chevron"], ramps: ["teal", "crystal"], pool: 200, count: 10, size: [7, 10], speed: [500, 1000], emit: "jet", spread: deg(14), gravity: 0.3, drag: 1.5, radius: 4, life: [0.7, 1], face: "travel", spin: 0 }),
    voice: { rate: 1.1, accent: (v, t) => v.glide(t, 300, 1200, 0.07, 0.14) },
  },
  {
    id: "applause",
    fx: fx({ shapes: ["palms"], ramps: ["ivory", "gold"], pool: 180, count: 8, size: [8, 12], speed: [360, 700], spread: deg(120), gravity: 0.8, radius: 6, life: [1.4, 2], spin: 3, grow: true }),
    voice: { crowd: 6, gain: 0.6 },
  },
  {
    id: "mittens",
    fx: fx({ shapes: ["mitten"], ramps: ["teal", "sea"], pool: 160, count: 7, size: [9, 13], speed: [320, 620], spread: deg(110), gravity: 0.8, radius: 6, restitution: 0.15, friction: 0.7, life: [1.8, 2.4], spin: 4, tumble: 4 }),
    voice: { rate: 0.85, filter: ["lowpass", 1100], accent: (v, t) => v.knock(t, 110, 0.12, 0.08) },
  },
  {
    id: "jugs",
    fx: fx({ shapes: ["jug"], ramps: ["sea", "glass", "teal"], pool: 140, count: 6, size: [9, 13], speed: [420, 720], spread: deg(80), gravity: 1.1, drag: 0.5, radius: 6, restitution: 0.4, friction: 0.5, life: [2, 2.6], spin: 5, tumble: 3, keep: true }),
    voice: { accent: (v, t, r) => Math.max(v.glide(t + 0.03, 420 + r() * 80, 180, 0.12, 0.12), v.glide(t + 0.15, 380 + r() * 80, 160, 0.09, 0.1)) },
  },
  {
    id: "splash",
    fx: fx({ shapes: ["drop", "dot"], ramps: ["sea", "crystal"], pool: 260, count: 16, size: [4, 8], speed: [460, 820], spread: deg(80), gravity: 1.4, drag: 0.4, radius: 3, restitution: 0.1, friction: 0.9, life: [0.9, 1.3], face: "travel", spin: 0, stretch: 360 }),
    voice: { rate: 0.92, filter: ["lowpass", 2400], accent: (v, t, r) => v.glide(t + 0.01, 260 + r() * 60, 900, 0.1, 0.07) },
  },
  {
    id: "stardust",
    fx: fx({ shapes: ["twinkle"], ramps: ["snow", "ember", "sky"], pool: 260, count: 14, size: [3, 6], speed: [300, 620], emit: "jet", spread: deg(30), gravity: -0.05, drag: 2, radius: 2, life: [2, 3], spin: 2, sway: 90, pulse: 0.4, blink: 9 }),
    voice: { echo: [0.12, 0.4], accent: (v, t, r) => v.bell(t + 0.02, step(r, [19, 20, 21]), 0.035, 0.5) },
  },
  {
    id: "comets",
    fx: fx({ shapes: ["spark"], ramps: ["sky", "snow"], pool: 120, count: 4, size: [8, 12], speed: [700, 1000], emit: "sides", spread: deg(30), gravity: 0.25, drag: 0.9, radius: 4, life: [0.8, 1.2], face: "travel", spin: 0, stretch: 240, curl: 0.8 }),
    voice: { rate: 0.95, accent: (v, t) => v.air(t, 2600, 500, 0.06, 0.45, 2) },
  },
  {
    id: "honeycomb",
    fx: fx({ shapes: ["hex"], ramps: ["gold", "ember"], pool: 200, count: 12, size: [6, 9], speed: [200, 280], emit: "ring", gravity: 0.1, drag: 3, radius: 5, life: [1, 1.4], spin: 0, grow: true }),
    voice: { rate: 0.9, accent: (v, t, r) => v.knock(t, step(r, [8, 9, 10]), 0.12, 0.07) },
  },
  {
    id: "wood",
    fx: fx({ shapes: ["wedge", "sliver"], ramps: ["wood", "clay"], pool: 220, count: 12, size: [6, 10], speed: [440, 820], spread: deg(120), gravity: 1.1, drag: 0.7, radius: 3, restitution: 0.4, friction: 0.5, life: [1.8, 2.4], spin: 10, tumble: 8, keep: true }),
    voice: {
      gain: 0.5,
      accent: (v, t, r) => {
        const f = step(r, [11, 12, 13, 14, 15]);
        v.tick(t, f * 2.7, 0.09, 0.012);
        return v.knock(t, f, 0.22, 0.075);
      },
    },
  },
  {
    id: "triangles",
    fx: fx({ shapes: ["triangle"], ramps: ["plum", "berry", "gold"], pool: 220, count: 12, size: [6, 10], speed: [420, 820], spread: deg(130), gravity: 0.8, radius: 4, life: [1.3, 1.9], spin: 12 }),
    voice: { accent: (v, t) => v.bell(t + 0.01, 3520, 0.04, 0.8) },
  },
  {
    id: "snap",
    fx: fx({ shapes: ["dot"], ramps: ["ivory", "silver"], pool: 160, count: 10, size: [2, 4], speed: [600, 900], emit: "ring", gravity: 0, drag: 7, radius: 2, life: [0.2, 0.35], spin: 0 }),
    voice: {
      rate: 1.45,
      filter: ["highpass", 2400],
      accent: (v, t, r) => {
        v.noise(t, "highpass", 3800 + r() * 300, 0.7, 0.18, 0.035);
        return v.tick(t, 2700 + r() * 250, 0.5, 0.022);
      },
    },
  },
  {
    id: "stadium",
    fx: fx({ shapes: ["chip"], ramps: ["teal", "gold"], pool: 300, count: 20, size: [4, 7], speed: [600, 1000], emit: "sides", spread: deg(50), gravity: 0.6, drag: 1.6, radius: 3, restitution: 0.2, friction: 0.6, life: [1.8, 2.6], spin: 8, tumble: 12, keep: true }),
    voice: { rate: 0.78, echo: [0.24, 0.32], crowd: 2 },
  },
  {
    id: "bells",
    fx: fx({ shapes: ["bell"], ramps: ["gold", "ember"], pool: 140, count: 6, size: [8, 12], speed: [380, 640], spread: deg(90), gravity: 0.7, radius: 6, life: [1.4, 2], face: "upright", sway: 40, grow: true }),
    voice: {
      gain: 0.6,
      accent: (v, t, r) => {
        v.tick(t, 6000, 0.03, 0.008);
        return v.bell(t, step(r, [15, 16, 17, 18, 19]), 0.08, 0.42);
      },
    },
  },
  {
    id: "dandelion",
    fx: fx({ shapes: ["seed"], ramps: ["ivory", "snow"], pool: 200, count: 9, size: [8, 11], speed: [120, 260], spread: deg(150), gravity: -0.06, drag: 2.4, radius: 4, life: [4, 5.5], face: "upright", sway: 70, perch: true, keep: true }),
    voice: { rate: 0.86, filter: ["lowpass", 1500], gain: 0.7, accent: (v, t) => v.air(t, 1400, 3200, 0.03, 0.5) },
  },
  {
    id: "disco",
    fx: fx({ shapes: ["chip", "pixel"], ramps: ["silver", "sky", "violet"], pool: 240, count: 14, size: [4, 7], speed: [420, 640], emit: "ring", gravity: 0.4, drag: 1.6, radius: 3, life: [1.2, 1.8], spin: 2, tumble: 18, glint: 1 }),
    voice: { echo: [0.125, 0.5], accent: (v, t) => v.tick(t + 0.125, 1600, 0.06, 0.02) },
  },
  {
    id: "kaleidoscope",
    fx: fx({ shapes: ["gem", "triangle"], ramps: RAINBOW, pool: 260, count: 16, size: [5, 8], speed: [300, 420], emit: "ring", gravity: 0, drag: 1.4, radius: 3, life: [1, 1.4], spin: 6, curl: -2.6, glint: 0.5 }),
    voice: { rate: 1.02, hits: [0.06], accent: (v, t, r) => v.pluck(t + 0.12, step(r, [14, 16, 18]), 0.05, 0.2) },
  },
  {
    id: "backwards",
    fx: fx({ shapes: ["dot", "spark"], ramps: ["violet", "crystal"], pool: 220, count: 16, size: [3, 6], speed: [260, 340], emit: "implode", gravity: 0, drag: 0, radius: 2, face: "travel", spin: 0, stretch: 180 }),
    voice: { reverse: true, rate: 1.05 },
  },
  {
    id: "ripples",
    fx: fx({ shapes: ["hoop"], ramps: ["teal", "sea"], pool: 60, count: 3, size: [6, 9], speed: [0, 20], emit: "ring", gravity: 0, drag: 6, radius: 2, life: [0.8, 1.1], face: "upright", spin: 0, swell: 7 }),
    voice: { rate: 0.95, echo: [0.16, 0.55], filter: ["lowpass", 2800] },
  },
  {
    id: "sparklers",
    fx: fx({ shapes: ["spark"], ramps: ["ember", "snow"], pool: 300, count: 18, size: [3, 5], speed: [260, 620], emit: "ring", gravity: 0.5, drag: 2.6, radius: 2, life: [0.35, 0.6], face: "travel", spin: 0, stretch: 160, curl: 4 }),
    voice: { rate: 1.18, accent: (v, t) => v.noise(t, "highpass", 6000, 0.5, 0.06, 0.35) },
  },
  {
    id: "butterflies",
    fx: fx({ shapes: ["butterfly"], ramps: ["violet", "berry", "ember", "crystal"], pool: 160, count: 6, size: [8, 11], speed: [200, 360], spread: deg(140), gravity: -0.06, drag: 2.2, radius: 5, life: [4, 5.5], face: "upright", tumble: 14, sway: 120, perch: true }),
    voice: {
      rate: 0.9,
      filter: ["lowpass", 1800],
      accent: (v, t) => {
        let end = t;
        for (let i = 0; i < 4; i++) end = Math.max(end, v.noise(t + 0.05 + i * 0.06, "bandpass", 900, 1.2, 0.04, 0.03));
        return end;
      },
    },
  },
  {
    id: "ink",
    fx: fx({ shapes: ["splat", "drop"], ramps: ["ink", "night"], pool: 160, count: 7, size: [6, 11], speed: [200, 420], emit: "spill", spread: deg(120), gravity: 1.3, drag: 0.8, radius: 5, restitution: 0, friction: 1, life: [2, 2.6], spin: 2 }),
    voice: { rate: 0.7, filter: ["lowpass", 900], gain: 1.3, accent: (v, t) => v.knock(t + 0.02, 70, 0.14, 0.12) },
  },
];

export const LOOKS = Object.fromEntries(LIST.map((l) => [l.id, l])) as Record<SkinId, Look>;
