import { cross, kindOf, rng, wild, type Genome } from "./genome";
import { BEDS, CATWALK, cellAt, cellCenter, ELDER, ROOM, shadeAt, SOIL_CELLS, soilTop } from "./layout";
import { SPECIES, type Clock, type SpeciesId } from "./species";

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
export const MAX_CATCH_UP = 90 * DAY;
export const LOOSE_CAP = 24;
export const PLANT_CAP = 48;

export interface Plant {
  id: number;
  g: Genome;
  x: number;
  z: number;
  growth: number;
  health: number;
  dry: number;
  rot: number;
  dead: number;
  shoots: number;
  shootT: number;
  cuts: number;
  bloomT: number;
  donor: Genome | null;
  fruit: number;
  seeded: number;
  capped: boolean;
}

export type LooseKind = "seed" | "cutting";

export interface Loose {
  id: number;
  kind: LooseKind;
  g: Genome;
  x: number;
  y: number;
  z: number;
  t: number;
  age: number;
}

export interface GardenState {
  v: 1;
  born: number;
  last: number;
  seen: number;
  rng: number;
  seq: number;
  plants: Plant[];
  loose: Loose[];
  water: number[];
  food: number[];
  found: string[];
  days: number[];
  care: number[];
  mist: number;
  pouch: Genome | null;
}

export type SimEvent =
  | { kind: "sprout"; id: number }
  | { kind: "bloom"; id: number; first: boolean; name: string }
  | { kind: "seed"; id: number }
  | { kind: "fruit"; id: number }
  | { kind: "die"; id: number }
  | { kind: "mist" }
  | { kind: "cap"; id: number };

export interface Env {
  tz: number;
  present: boolean;
}

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export const localHour = (ms: number, tz: number) => ((((ms - tz * 60_000) / HOUR) % 24) + 24) % 24;
export const localDay = (ms: number, tz: number) => Math.floor((ms - tz * 60_000) / DAY);

export const daylight = (hour: number) => 0.06 + 0.94 * smooth(5.5, 7.5, hour) * (1 - smooth(18.5, 20.5, hour));

export function clockOf(g: Genome): Clock {
  if (g.night > 0.5) return "night";
  return SPECIES[g.sp].opens;
}

export function isOpen(clock: Clock, hour: number) {
  if (clock === "night") return hour >= 20 || hour < 5;
  if (clock === "noon") return hour >= 10.5 && hour < 14;
  if (clock === "dawn") return hour >= 5 && hour < 8;
  return true;
}

const HEIGHT: Record<SpeciesId, number> = { bell: 0.5, fern: 0.75, cane: 2.6, lantern: 2.3, plate: 1.5, moss: 0.06, elder: 4.6, cap: 0.18 };

export const sizeOf = (p: Plant) => {
  const sp = SPECIES[p.g.sp];
  return clamp(0.08 + 0.92 * Math.pow(clamp(p.growth / sp.grown), 0.55));
};

export const heightOf = (p: Plant) => HEIGHT[p.g.sp] * SPECIES[p.g.sp].size * p.g.tall * sizeOf(p);

export const alive = (p: Plant) => p.dead === 0;

export function stageOf(p: Plant) {
  const sp = SPECIES[p.g.sp];
  if (p.dead) return "dead" as const;
  if (p.growth < sp.young) return "sprout" as const;
  if (p.growth < sp.grown) return "young" as const;
  if (p.growth < sp.bloom) return "grown" as const;
  return "bloom" as const;
}

export function waterNeed(p: Plant, w: number) {
  const t = p.g.thirst;
  const dryLine = 0.12 + 0.3 * t;
  const wetLine = 0.8 + 0.18 * t;
  return { dryness: clamp((dryLine - w) / dryLine), wet: clamp((w - wetLine) / (1.0001 - wetLine)) };
}

export function emptyState(now: number, seed: number): GardenState {
  return { v: 1, born: now, last: now, seen: now, rng: seed | 0, seq: 1, plants: [], loose: [], water: SOIL_CELLS.map(() => 0.5), food: SOIL_CELLS.map(() => 0.6), found: [], days: [], care: [], mist: -1, pouch: null };
}

const SOIL_INDEX = new Map(SOIL_CELLS.map((c, i) => [c, i]));
export const soilIndex = (x: number, z: number) => SOIL_INDEX.get(cellAt(x, z)) ?? -1;

export function waterAt(s: GardenState, x: number, z: number) {
  const i = soilIndex(x, z);
  return i < 0 ? 0 : s.water[i];
}

export function addWater(s: GardenState, x: number, z: number, litres: number) {
  const i = soilIndex(x, z);
  if (i < 0) return false;
  s.water[i] = clamp(s.water[i] + litres / 3.5);
  const share = litres / 14;
  for (const [dx, dz] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) {
    const j = soilIndex(x + dx, z + dz);
    if (j >= 0) s.water[j] = clamp(s.water[j] + share / 3.5);
  }
  return true;
}

export function plant(s: GardenState, g: Genome, x: number, z: number, growth = 0): Plant {
  const sp = SPECIES[g.sp];
  const p: Plant = { id: s.seq++, g, x, z, growth, health: 0.8, dry: 0, rot: 0, dead: 0, shoots: sp.shoots ? Math.min(sp.shoots, Math.floor((growth / sp.grown) * 3)) : 0, shootT: 0, cuts: 0, bloomT: 0, donor: null, fruit: 0, seeded: 0, capped: false };
  s.plants.push(p);
  return p;
}

export function drop(s: GardenState, kind: LooseKind, g: Genome, x: number, y: number, z: number): Loose {
  const l: Loose = { id: s.seq++, kind, g, x, y, z, t: 0, age: 0 };
  s.loose.push(l);
  while (s.loose.length > LOOSE_CAP) {
    const i = s.loose.findIndex((l) => l.y < ROOM.wall);
    s.loose.splice(Math.max(0, i), 1);
  }
  return l;
}

export function sow(now: number, seed: number): GardenState {
  const s = emptyState(now, seed);
  const r = () => rng(s);
  const g = (sp: SpeciesId) => wild(sp, r);
  plant(s, g("bell"), -6.1, -11.4, 2.6);
  plant(s, g("bell"), -5.2, -12.3, 2.2);
  plant(s, g("bell"), -6.4, -13.6, 0.7);
  plant(s, g("plate"), 5.6, -11.6, 6);
  plant(s, g("cane"), 3.6, -13.8, 5);
  plant(s, g("fern"), -4.2, -23.6, 0.002);
  plant(s, g("fern"), -6.0, -20.2, 1.4);
  plant(s, g("lantern"), -6.85, -24.9, 5.2);
  plant(s, g("fern"), -3.4, -19.6, 0.8);
  plant(s, g("bell"), 4.0, -19.5, 1.0);
  plant(s, g("plate"), 6.2, -20.6, 3);
  plant(s, g("elder"), ELDER.x, ELDER.z, 3);
  drop(s, "seed", g("bell"), -4.0, BEDS[0].top, -11.2);
  drop(s, "seed", g("bell"), -3.4, BEDS[0].top, -12.6);
  drop(s, "seed", g("plate"), 4.4, BEDS[3].top, -21.0);
  drop(s, "seed", g("cane"), 5.8, BEDS[3].top, -23.4);
  drop(s, "seed", g("moss"), 0.1, CATWALK.deck, CATWALK.z1 - 0.5);
  SOIL_CELLS.forEach((c, i) => {
    const [x, z] = cellCenter(c);
    s.water[i] = x < 0 && z > -16 ? 0.06 : 0.48 + 0.1 * r();
  });
  return s;
}

function neighbourShade(s: GardenState, p: Plant, h: number) {
  let light = 1;
  for (const q of s.plants) {
    if (q === p || !alive(q)) continue;
    const hq = heightOf(q);
    if (hq < h + 0.3) continue;
    const reach = SPECIES[q.g.sp].spread * sizeOf(q) * 1.4;
    if (Math.hypot(q.x - p.x, q.z - p.z) < reach) light *= 0.62;
  }
  return Math.max(0.28, light);
}

function crowding(s: GardenState, p: Plant) {
  const sp = SPECIES[p.g.sp];
  const rp = sp.spread * sizeOf(p);
  let c = 0;
  for (const q of s.plants) {
    if (q === p || !alive(q) || q.g.sp === "moss" || p.g.sp === "moss") continue;
    const rq = SPECIES[q.g.sp].spread * sizeOf(q);
    if (rq < rp * 0.6) continue;
    const overlap = rp + rq - Math.hypot(q.x - p.x, q.z - p.z);
    if (overlap > 0) c += overlap / (rp + rq);
  }
  return c;
}

export function conditions(s: GardenState, p: Plant, hour: number) {
  const w = waterAt(s, p.x, p.z);
  const { dryness, wet } = waterNeed(p, w);
  const sp = SPECIES[p.g.sp];
  const lit = daylight(hour) * shadeAt(p.x, p.z) * neighbourShade(s, p, heightOf(p));
  const lightF = clamp(1 - Math.abs(lit - p.g.sun) * 0.9, 0.12, 1);
  const waterF = (1 - dryness) * (1 - wet * sp.rot * 0.8);
  const i = soilIndex(p.x, p.z);
  const food = i < 0 ? 0.4 : s.food[i];
  const crowd = crowding(s, p);
  const over = sp.shoots ? Math.max(0, p.shoots - sp.shoots * 0.6) / sp.shoots : 0;
  return { w, dryness, wet, lit, lightF, waterF, foodF: 0.55 + 0.45 * food, spaceF: 1 / (1 + 1.6 * crowd), vigor: (1 - over * 0.7) * (1 + Math.min(p.cuts, 2) * 0.15) };
}

function kill(s: GardenState, p: Plant, at: number, events: SimEvent[]) {
  p.dead = at;
  events.push({ kind: "die", id: p.id });
}

function scatter(s: GardenState, p: Plant, n: number, r: () => number) {
  const sp = SPECIES[p.g.sp];
  for (let k = 0; k < n; k++) {
    const a = r() * Math.PI * 2;
    const d = sp.spread * (0.5 + r() * 1.3);
    const x = p.x + Math.cos(a) * d;
    const z = p.z + Math.sin(a) * d;
    const top = soilTop(x, z);
    drop(s, "seed", cross(p.g, p.donor, r), x, top ?? 0.02, z);
  }
}

function tick(s: GardenState, h: number, at: number, env: Env, events: SimEvent[]) {
  const r = () => rng(s);
  const hour = localHour(at, env.tz);
  const day = localDay(at, env.tz);
  if (hour >= 6 && hour < 6.5 && s.mist !== day) {
    s.mist = day;
    s.water = s.water.map((w) => clamp(w + 0.12));
    events.push({ kind: "mist" });
  }
  for (let i = 0; i < s.water.length; i++) s.water[i] = clamp(s.water[i] - h * 0.012);

  const away = at - s.seen;
  const living = s.plants.filter(alive);
  const open = new Map<Plant, boolean>();

  for (const p of living) {
    const sp = SPECIES[p.g.sp];
    const c = conditions(s, p, hour);
    const target = clamp(0.2 + 0.8 * Math.min(c.waterF, c.lightF, c.spaceF + 0.25));
    p.health += (target - p.health) * Math.min(1, h / 3);
    p.dry = c.dryness > 0.6 ? p.dry + h : Math.max(0, p.dry - h * 2);
    p.rot = c.wet > 0.35 && sp.rot > 0.3 ? p.rot + h * sp.rot : Math.max(0, p.rot - h);
    const perennial = !Number.isFinite(sp.life);
    if (p.dry > (perennial ? 120 : 36) || p.rot > 30 || (p.g.sp === "moss" && c.lit > 0.75 && p.health < 0.3)) {
      kill(s, p, at, events);
      continue;
    }
    const resting = perennial && p.dry > 24;
    const rate = resting ? 0 : c.waterF * c.lightF * c.foodF * c.spaceF * c.vigor;
    p.growth += h * rate;
    if (p.growth > sp.life) {
      if (p.seeded === 0 && p.growth >= sp.bloom) scatter(s, p, sp.seeds, r);
      kill(s, p, at, events);
      continue;
    }
    p.cuts = Math.max(0, p.cuts - h / 48);
    if (sp.shoots && p.growth > sp.young) {
      p.shootT += h * rate;
      const period = Math.max(0.6, sp.grown / 2.5);
      while (p.shootT > period) {
        p.shootT -= period;
        if (p.shoots < Math.ceil(sp.shoots * 1.5)) p.shoots++;
      }
    }
    const i = soilIndex(p.x, p.z);
    const size = sizeOf(p);
    if (i >= 0) {
      s.water[i] = clamp(s.water[i] - h * 0.02 * p.g.thirst * size);
      s.food[i] = clamp(s.food[i] - h * 0.0015 * size);
    }
    const ready = p.growth >= sp.bloom && (p.g.sp !== "elder" || s.care.length >= 7);
    const o = ready && p.health > 0.35 && isOpen(clockOf(p.g), hour);
    open.set(p, o);
    if (o) {
      const kind = kindOf(p.g);
      const first = !s.found.includes(kind);
      if (first) s.found.push(kind);
      if (first || p.bloomT === 0) events.push({ kind: "bloom", id: p.id, first, name: kind });
    }
    if (ready && !resting) {
      p.bloomT += h * rate * (o || clockOf(p.g) === "dawn" ? 1 : 0.5);
      const cycle = sp.cycle * (p.g.sp === "elder" ? (s.care.length >= 21 ? 1 : 1e9) : 1);
      if (p.bloomT >= cycle && (clockOf(p.g) !== "dawn" || o)) {
        p.bloomT = 0;
        p.seeded++;
        if (p.g.sp === "lantern" || p.g.sp === "elder") {
          p.fruit = Math.min(3, p.fruit + 1);
          events.push({ kind: "fruit", id: p.id });
          scatter(s, p, 1, r);
        } else {
          scatter(s, p, sp.seeds, r);
          events.push({ kind: "seed", id: p.id });
        }
        p.donor = null;
      }
    }
  }

  const night = hour >= 20 || hour < 5;
  for (const [p, o] of open) {
    if (!o) continue;
    const chance = (night ? 0.7 : 0.25) * h;
    if (r() > chance) continue;
    const near = [...open].filter(([q, qo]) => qo && q !== p && Math.hypot(q.x - p.x, q.z - p.z) < 5);
    if (!near.length) continue;
    const [q] = near[Math.floor(r() * near.length)];
    if (!p.donor || r() < 0.3) p.donor = q.g;
  }

  for (const p of s.plants) {
    if (alive(p)) continue;
    if (!p.capped && away > 2 * DAY && p.g.sp !== "cap" && soilTop(p.x, p.z) !== null) {
      p.capped = true;
      const cap = plant(s, wild("cap", r), p.x + 0.05, p.z + 0.05, 0.3);
      events.push({ kind: "cap", id: cap.id });
    }
  }
  s.plants = s.plants.filter((p) => {
    if (alive(p) || at - p.dead < 2 * DAY) return true;
    const i = soilIndex(p.x, p.z);
    if (i >= 0) s.food[i] = clamp(s.food[i] + 0.25);
    return false;
  });

  s.loose = s.loose.filter((l) => {
    l.age += h;
    const top = soilTop(l.x, l.z);
    const i = soilIndex(l.x, l.z);
    const onSoil = top !== null && i >= 0 && Math.abs(l.y - top) < 0.15;
    if (onSoil && s.water[i] > 0.22) l.t += h;
    const need = l.kind === "seed" ? SPECIES[l.g.sp].germinate : 1.5;
    if (onSoil && l.t >= need && s.plants.length < PLANT_CAP && !s.plants.some((p) => alive(p) && Math.hypot(p.x - l.x, p.z - l.z) < 0.22)) {
      const p = plant(s, l.g, l.x, l.z, l.kind === "cutting" ? SPECIES[l.g.sp].grown * 0.3 : 0);
      events.push({ kind: "sprout", id: p.id });
      return false;
    }
    if (l.age > 96 && l.y < ROOM.wall) {
      if (i >= 0) s.food[i] = clamp(s.food[i] + 0.05);
      return false;
    }
    return true;
  });
}

export function visit(s: GardenState, at: number, env: Env) {
  s.seen = at;
  const day = localDay(at, env.tz);
  if (!s.days.includes(day)) s.days = [...s.days, day].slice(-60);
  const elder = s.plants.find((p) => p.g.sp === "elder" && alive(p));
  if (elder && elder.health > 0.6 && !s.care.includes(day)) s.care = [...s.care, day].slice(-60);
}

export function advance(s: GardenState, now: number, env: Env): SimEvent[] {
  const events: SimEvent[] = [];
  if (now <= s.last) return events;
  const start = Math.max(s.last, now - MAX_CATCH_UP);
  const total = (now - start) / HOUR;
  const step = total > 72 ? 1 / 3 : 1 / 6;
  const n = Math.max(1, Math.ceil(total / step));
  const h = total / n;
  for (let k = 1; k <= n; k++) {
    const at = start + k * h * HOUR;
    tick(s, h, at, env, events);
    if (env.present) visit(s, at, env);
  }
  s.last = now;
  return events;
}
