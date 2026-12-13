import type { PaletteName } from "../../palette";

export type Vec3 = readonly [number, number, number];

export const SHAPES = ["icosahedron", "octahedron", "dodecahedron", "tetrahedron", "cube", "geode", "star", "egg", "token"] as const;
export type ShapeKind = (typeof SHAPES)[number];

export const STAGES = ["globe", "drop", "disco", "flip", "swarm", "breakout", "vortex", "nova"] as const;
export type StageId = (typeof STAGES)[number] | "calm";

export interface PartyTime {
  t: number;
  beat: number;
  bar: number;
  stage: StageId;
  progress: number;
  level: number;
  reduced: boolean;
}

export interface BallView {
  index: number;
  shape: ShapeKind;
  tint: PaletteName;
  radius: number;
  odd: boolean;
  position: Vec3;
  velocity: Vec3;
}

export interface ShapeSlot {
  kind: ShapeKind;
  weight?: number;
}

export interface MaterialSlot {
  gloss?: number;
  glow?: number;
  wire?: boolean;
  opacity?: number;
  tints?: readonly PaletteName[];
}

export interface PhysicsSlot {
  gravity?: number;
  bounce?: number;
  drag?: number;
  force?: (ball: BallView, time: PartyTime) => Vec3 | null;
}

export interface CameraSlot {
  offset?: (time: PartyTime) => Vec3;
  roll?: (time: PartyTime) => number;
  zoom?: (time: PartyTime) => number;
}

export interface LightSlot {
  hue?: number;
  strobe?: number;
  colors?: readonly PaletteName[];
  pulse?: number;
  level?: number;
  wash?: PaletteName;
}

export interface Note {
  freq: number;
  at: number;
  dur: number;
  gain: number;
  type?: OscillatorType | "noise";
  to?: number;
  attack?: number;
}

export interface Beat {
  index: number;
  bar: number;
  step: number;
  chord: readonly number[];
  time: PartyTime;
  note(degree: number, octave?: number): number;
}

export interface MusicSlot {
  id: string;
  gain?: number;
  play(beat: Beat): readonly Note[] | null;
}

export interface SpawnSlot {
  count?: number;
  size?: number;
}

export interface PartyFeature {
  id: string;
  order?: number;
  shapes?: readonly ShapeSlot[];
  material?: MaterialSlot;
  physics?: PhysicsSlot;
  camera?: CameraSlot;
  light?: LightSlot;
  music?: readonly MusicSlot[];
  spawn?: SpawnSlot;
}

export const LIMITS = {
  gravity: [0, 3],
  bounce: [0, 0.95],
  drag: [0, 4],
  force: 40,
  offset: 4,
  roll: 0.6,
  zoom: [0.6, 1.6],
  level: [0.25, 2.5],
  opacity: 0.35,
  colors: 4,
  layers: 16,
  size: [0.4, 2.2],
  count: [-0.75, 2],
} as const;

export const BASE_TINTS: readonly PaletteName[] = ["berry", "gold", "go", "seafoam", "crystal", "lagoon", "portal", "plum"];

export interface Composed {
  ids: readonly string[];
  shapes: readonly { kind: ShapeKind; weight: number }[];
  material: { gloss: number; glow: number; wire: boolean; opacity: number; tints: readonly PaletteName[] };
  gravity: number;
  bounce: number;
  drag: number;
  hasForce: boolean;
  force(ball: BallView, time: PartyTime): Vec3;
  camera(time: PartyTime): { offset: Vec3; roll: number; zoom: number };
  light: { hue: number; strobe: number; colors: readonly PaletteName[]; pulse: number; level: number; washes: readonly PaletteName[] };
  layers: readonly { id: string; feature: string; gain: number; play: MusicSlot["play"] }[];
  spawn: { count: number; size: number };
}

const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
const finite = (v: number) => (Number.isFinite(v) ? v : 0);
const capLength = (x: number, y: number, z: number, max: number): Vec3 => {
  const l = Math.hypot(x, y, z);
  return l > max ? [(x / l) * max, (y / l) * max, (z / l) * max] : [x, y, z];
};
const unique = <T,>(list: T[]) => [...new Set(list)];

export function compose(input: readonly PartyFeature[], o: { reduced?: boolean } = {}): Composed {
  const byId = new Map<string, PartyFeature>();
  for (const f of input) byId.set(f.id, f);
  const features = [...byId.values()].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const calm = !!o.reduced;

  const weights = new Map<ShapeKind, number>([["icosahedron", 1]]);
  for (const f of features) for (const s of f.shapes ?? []) weights.set(s.kind, (weights.get(s.kind) ?? 0) + Math.max(0, finite(s.weight ?? 1)));
  const shapes = SHAPES.filter((k) => (weights.get(k) ?? 0) > 0).map((kind) => ({ kind, weight: weights.get(kind)! }));

  let gloss = 0;
  let dim = 1;
  let wire = false;
  let opacity = 1;
  const tints: PaletteName[] = [];
  let gravity = 1;
  let bounce = 0;
  let drag = 0;
  const forces: NonNullable<PhysicsSlot["force"]>[] = [];
  const cameras: CameraSlot[] = [];
  let hue = 0;
  let strobe = 0;
  let pulse = 0;
  let level = 1;
  const washes: PaletteName[] = [];
  const colors: PaletteName[] = [];
  const layers: Composed["layers"][number][] = [];
  let count = 0;
  let size = 1;

  for (const f of features) {
    const m = f.material;
    if (m) {
      gloss = Math.max(gloss, clamp(m.gloss ?? 0, [0, 1]));
      dim *= 1 - clamp(m.glow ?? 0, [0, 1]);
      wire ||= !!m.wire;
      opacity *= clamp(m.opacity ?? 1, [0, 1]);
      tints.push(...(m.tints ?? []));
    }
    const p = f.physics;
    if (p) {
      gravity *= clamp(p.gravity ?? 1, [0, 10]);
      bounce += finite(p.bounce ?? 0);
      drag += Math.max(0, finite(p.drag ?? 0));
      if (p.force) forces.push(p.force);
    }
    if (f.camera) cameras.push(f.camera);
    const l = f.light;
    if (l) {
      hue += finite(l.hue ?? 0);
      strobe = Math.max(strobe, clamp(l.strobe ?? 0, [0, 1]));
      pulse = Math.max(pulse, clamp(l.pulse ?? 0, [0, 1]));
      colors.push(...(l.colors ?? []));
      level *= clamp(l.level ?? 1, [0.05, 20]);
      if (l.wash) washes.push(l.wash);
    }
    for (const layer of f.music ?? []) layers.push({ id: `${f.id}/${layer.id}`, feature: f.id, gain: clamp(layer.gain ?? 1, [0, 1]), play: layer.play });
    if (f.spawn) {
      count += finite(f.spawn.count ?? 0);
      size *= clamp(f.spawn.size ?? 1, [0.1, 10]);
    }
  }

  const kept = layers.slice(0, LIMITS.layers);
  const norm = 1 / Math.sqrt(Math.max(1, new Set(kept.map((l) => l.feature)).size));
  const forceScale = calm ? 0.15 : 1;

  return {
    ids: features.map((f) => f.id),
    shapes,
    material: {
      gloss,
      glow: 1 - dim,
      wire,
      opacity: Math.max(LIMITS.opacity, opacity),
      tints: tints.length ? unique(tints) : BASE_TINTS,
    },
    gravity: calm ? 0 : clamp(gravity, LIMITS.gravity),
    bounce: clamp(bounce, LIMITS.bounce),
    drag: clamp(drag, LIMITS.drag),
    hasForce: forces.length > 0,
    force(ball, time) {
      let x = 0;
      let y = 0;
      let z = 0;
      for (const fn of forces) {
        const v = fn(ball, time);
        if (!v) continue;
        x += finite(v[0]);
        y += finite(v[1]);
        z += finite(v[2]);
      }
      return capLength(x * forceScale, y * forceScale, z * forceScale, LIMITS.force * forceScale);
    },
    camera(time) {
      if (calm) return { offset: [0, 0, 0], roll: 0, zoom: 1 };
      let x = 0;
      let y = 0;
      let z = 0;
      let roll = 0;
      let zoom = 1;
      for (const c of cameras) {
        const v = c.offset?.(time);
        if (v) {
          x += finite(v[0]);
          y += finite(v[1]);
          z += finite(v[2]);
        }
        roll += finite(c.roll?.(time) ?? 0);
        zoom *= clamp(c.zoom?.(time) ?? 1, [0.1, 10]);
      }
      return {
        offset: capLength(x, y, z, LIMITS.offset),
        roll: clamp(roll, [-LIMITS.roll, LIMITS.roll]),
        zoom: clamp(zoom, LIMITS.zoom),
      };
    },
    light: {
      hue: ((hue % 360) + 360) % 360,
      strobe: calm ? 0 : strobe,
      colors: unique(colors).slice(0, LIMITS.colors),
      pulse: calm ? Math.min(pulse, 0.2) : pulse,
      level: clamp(level, LIMITS.level),
      washes: unique(washes),
    },
    layers: kept.map((l) => ({ ...l, gain: l.gain * norm })),
    spawn: { count: clamp(count, LIMITS.count), size: clamp(size, LIMITS.size) },
  };
}

export function pickShape(shapes: Composed["shapes"], seed: number): ShapeKind {
  const total = shapes.reduce((s, x) => s + x.weight, 0);
  let r = (((Math.sin(seed * 12.9898 + 78.233) * 43758.5453) % 1) + 1) % 1;
  r *= total;
  for (const s of shapes) {
    if (r < s.weight) return s.kind;
    r -= s.weight;
  }
  return shapes[shapes.length - 1].kind;
}

const live = new Map<string, PartyFeature>();
const listeners = new Set<() => void>();

export function addPartyFeature(feature: PartyFeature) {
  live.set(feature.id, feature);
  for (const fn of listeners) fn();
  return () => {
    if (live.get(feature.id) !== feature) return;
    live.delete(feature.id);
    for (const fn of listeners) fn();
  };
}

export const partyFeatures = (): readonly PartyFeature[] => [...live.values()];

export function onPartyFeatures(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
