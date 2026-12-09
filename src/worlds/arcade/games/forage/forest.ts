import { baseGrams, classify, generateGuide, strangerTraits, twinsOf, type Guide, type Species } from "./guide";
import { deadlyShare, strangerShare, twinSpread, twinTiers } from "./ramp";
import { mulberry, pick, range, type Rng } from "./rng";
import type { Traits } from "./traits";

export const PLAY_RADIUS = 31;
const PATCHES = 26;

export interface Tree {
  x: number;
  z: number;
  r: number;
  height: number;
  lean: number;
  tone: number;
}

export interface Log {
  x: number;
  z: number;
  angle: number;
  length: number;
  r: number;
}

export interface Stump {
  x: number;
  z: number;
  r: number;
  h: number;
}

export interface Rock {
  x: number;
  z: number;
  r: number;
  yaw: number;
}

export interface Spawn {
  id: number;
  x: number;
  y: number;
  z: number;
  traits: Traits;
  species: Species | null;
  deadly: boolean;
  emerge: number;
  size: number;
  yaw: number;
  tilt: number;
  variant: number;
  grams: number;
}

export interface Forest {
  seed: number;
  jug: { x: number; z: number; yaw: number };
  guide: Guide;
  trees: Tree[];
  logs: Log[];
  stumps: Stump[];
  rocks: Rock[];
  spawns: Spawn[];
}

export function segmentDistance(log: Log, x: number, z: number) {
  const dx = Math.cos(log.angle);
  const dz = Math.sin(log.angle);
  const along = Math.max(-log.length / 2, Math.min(log.length / 2, (x - log.x) * dx + (z - log.z) * dz));
  return Math.hypot(x - (log.x + dx * along), z - (log.z + dz * along));
}

function disc(rng: Rng, radius: number, cx = 0, cz = 0): [number, number] {
  const a = rng() * Math.PI * 2;
  const r = Math.sqrt(rng()) * radius;
  return [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
}

class Layout {
  trees: Tree[] = [];
  logs: Log[] = [];
  stumps: Stump[] = [];
  rocks: Rock[] = [];
  spawns: Spawn[] = [];

  constructor(private rng: Rng) {}

  blocked(x: number, z: number, pad: number) {
    return (
      this.trees.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + pad) ||
      this.rocks.some((r) => Math.hypot(r.x - x, r.z - z) < r.r + pad) ||
      this.stumps.some((s) => Math.hypot(s.x - x, s.z - z) < s.r + pad) ||
      this.logs.some((l) => segmentDistance(l, x, z) < l.r + pad)
    );
  }

  crowded(x: number, z: number, gap: number) {
    return this.spawns.some((s) => Math.hypot(s.x - x, s.z - z) < gap);
  }

  scatterTrees() {
    const rng = this.rng;
    for (let i = 0; i < 900 && this.trees.length < 46; i++) {
      const [x, z] = disc(rng, PLAY_RADIUS + 2);
      if (Math.hypot(x, z) < 6.5 || this.trees.some((t) => Math.hypot(t.x - x, t.z - z) < 4.8)) continue;
      this.trees.push({ x, z, r: range(rng, 0.45, 0.85), height: range(rng, 12, 18), lean: range(rng, -0.04, 0.04), tone: rng() });
    }
    for (let i = 0; i < 2400 && this.trees.length < 170; i++) {
      const a = rng() * Math.PI * 2;
      const d = range(rng, PLAY_RADIUS + 3, PLAY_RADIUS + 18);
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      if (this.trees.some((t) => Math.hypot(t.x - x, t.z - z) < 2.6)) continue;
      this.trees.push({ x, z, r: range(rng, 0.5, 1), height: range(rng, 13, 19), lean: range(rng, -0.05, 0.05), tone: rng() });
    }
  }

  scatterLogs() {
    const rng = this.rng;
    for (let i = 0; i < 600 && this.logs.length < 9; i++) {
      const first = this.logs.length === 0;
      const [x, z] = first ? disc(rng, 1.2, ...polar(rng() * Math.PI * 2, 5.5)) : disc(rng, PLAY_RADIUS - 4);
      const log: Log = { x, z, angle: rng() * Math.PI, length: range(rng, 4, 6.5), r: range(rng, 0.38, 0.55) };
      if (!first && Math.hypot(x, z) < 5) continue;
      const ends = [-1, 1].map((s) => [x + (Math.cos(log.angle) * s * log.length) / 2, z + (Math.sin(log.angle) * s * log.length) / 2]);
      if (ends.some(([ex, ez]) => Math.hypot(ex, ez) > PLAY_RADIUS - 2 || Math.hypot(ex, ez) < 2.5)) continue;
      const clear = [0, 0.25, 0.5, 0.75, 1].every((k) => {
        const px = ends[0][0] + (ends[1][0] - ends[0][0]) * k;
        const pz = ends[0][1] + (ends[1][1] - ends[0][1]) * k;
        return !this.blocked(px, pz, log.r + 1.2);
      });
      if (clear) this.logs.push(log);
    }
    for (let i = 0; i < 300 && this.stumps.length < 9; i++) {
      const [x, z] = disc(rng, PLAY_RADIUS - 3);
      if (Math.hypot(x, z) < 6 || this.blocked(x, z, 1.8)) continue;
      this.stumps.push({ x, z, r: range(rng, 0.45, 0.7), h: range(rng, 0.35, 0.7) });
    }
    for (let i = 0; i < 300 && this.rocks.length < 14; i++) {
      const [x, z] = disc(rng, PLAY_RADIUS - 1);
      if (Math.hypot(x, z) < 4 || this.blocked(x, z, 1.4)) continue;
      this.rocks.push({ x, z, r: range(rng, 0.35, 0.9), yaw: rng() * Math.PI * 2 });
    }
  }

  woodSpot(cx: number, cz: number): [number, number, number] | null {
    const rng = this.rng;
    const woods = [
      ...this.logs.map((log) => ({ d: segmentDistance(log, cx, cz), log, stump: null as Stump | null })),
      ...this.stumps.map((stump) => ({ d: Math.hypot(stump.x - cx, stump.z - cz), log: null as Log | null, stump })),
    ].sort((a, b) => a.d - b.d);
    for (const wood of woods.slice(0, 3)) {
      for (let i = 0; i < 14; i++) {
        let x: number;
        let z: number;
        let y: number;
        if (wood.log) {
          const { log } = wood;
          const along = range(rng, -log.length / 2 + 0.45, log.length / 2 - 0.45);
          const side = range(rng, -0.45, 0.45) * log.r;
          x = log.x + Math.cos(log.angle) * along - Math.sin(log.angle) * side;
          z = log.z + Math.sin(log.angle) * along + Math.cos(log.angle) * side;
          y = log.r + Math.sqrt(log.r * log.r - side * side) - 0.03;
        } else {
          const stump = wood.stump!;
          [x, z] = disc(rng, stump.r * 0.55, stump.x, stump.z);
          y = stump.h;
        }
        if (!this.crowded(x, z, 0.62)) return [x, y, z];
      }
    }
    return null;
  }

  groundSpot(cx: number, cz: number, spread: number): [number, number, number] | null {
    for (let i = 0; i < 40; i++) {
      const [x, z] = disc(this.rng, spread + i * 0.05, cx, cz);
      if (Math.hypot(x, z) > PLAY_RADIUS - 1 || Math.hypot(x, z) < 1.4) continue;
      if (this.blocked(x, z, 0.45) || this.crowded(x, z, 0.8)) continue;
      return [x, 0, z];
    }
    return null;
  }

  add(guide: Guide, traits: Traits, emerge: number, cx: number, cz: number, spread: number) {
    const spot = traits.substrate === "wood" ? this.woodSpot(cx, cz) : this.groundSpot(cx, cz, spread);
    if (!spot) return;
    const rng = this.rng;
    const { species, deadly } = classify(guide, traits);
    const size = range(rng, 0.78, 1.3);
    this.spawns.push({
      id: this.spawns.length,
      x: spot[0],
      y: spot[1],
      z: spot[2],
      traits,
      species,
      deadly,
      emerge,
      size,
      yaw: rng() * Math.PI * 2,
      tilt: range(rng, -0.12, 0.12),
      variant: Math.floor(rng() * 1e9),
      grams: Math.round(baseGrams(traits) * size * size),
    });
  }
}

const polar = (a: number, d: number): [number, number] => [Math.cos(a) * d, Math.sin(a) * d];

function deadlyFor(rng: Rng, guide: Guide, parent: Species, e: number): Traits {
  if (rng() < strangerShare(e)) return strangerTraits(rng, guide);
  const [lo, hi] = twinTiers(e);
  const twins = twinsOf(guide, parent);
  const fitting = twins.filter((t) => t.tier >= lo && t.tier <= hi);
  const pool = fitting.length ? fitting : [...twins].sort((a, b) => Math.abs(a.tier - hi) - Math.abs(b.tier - hi)).slice(0, 1);
  return pick(rng, pool).traits;
}

export function generateForest(seed: number): Forest {
  const guide = generateGuide(seed);
  const rng = mulberry(seed ^ 0xf0e57);
  const layout = new Layout(rng);
  layout.scatterTrees();
  layout.scatterLogs();

  const base = rng() * Math.PI * 2;
  guide.edible.forEach((edible, i) => {
    const log = layout.logs[0];
    const [cx, cz] = edible.traits.substrate === "wood" ? [log.x, log.z] : polar(base + (i * Math.PI * 2) / guide.edible.length, range(rng, 3.6, 5.5));
    layout.add(guide, edible.traits, 0, cx, cz, 1.4);
    layout.add(guide, edible.traits, 0, cx, cz, 1.6);
    layout.add(guide, deadlyFor(rng, guide, edible, 0), 0, ...polar(base + (i + 0.5) * ((Math.PI * 2) / 3), range(rng, 5, 7.5)), 1.5);
  });
  for (let i = 0; i < 3; i++) layout.add(guide, strangerTraits(rng, guide), 0, ...disc(rng, 9), 2);

  for (let p = 0; p < PATCHES; p++) {
    const e = 0.03 + (0.86 * p) / (PATCHES - 1) + range(rng, -0.01, 0.01);
    const parent = guide.edible[p % guide.edible.length];
    let center = disc(rng, PLAY_RADIUS - 3);
    for (let tries = 0; tries < 20 && layout.spawns.some((s) => Math.hypot(s.x - center[0], s.z - center[1]) < 4.5); tries++) {
      center = disc(rng, PLAY_RADIUS - 3);
    }
    const members = 3 + Math.floor(rng() * 2);
    for (let m = 0; m < members; m++) {
      if (m > 0 && rng() < deadlyShare(e)) {
        const away = polar(rng() * Math.PI * 2, twinSpread(e));
        layout.add(guide, deadlyFor(rng, guide, parent, e), e, center[0] + away[0], center[1] + away[1], 1.1);
      } else {
        layout.add(guide, parent.traits, e, center[0], center[1], 1.6);
      }
    }
  }

  let jug = { x: 0, z: 12, yaw: 0 };
  for (let i = 0; i < 200; i++) {
    const a = rng() * Math.PI * 2;
    const d = range(rng, 9, 22);
    const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
    if (!layout.blocked(x, z, 1) && !layout.crowded(x, z, 1.5)) {
      jug = { x, z, yaw: rng() * Math.PI * 2 };
      break;
    }
  }

  return { seed, jug, guide, trees: layout.trees, logs: layout.logs, stumps: layout.stumps, rocks: layout.rocks, spawns: layout.spawns };
}
