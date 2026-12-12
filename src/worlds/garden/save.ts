import type { Genome } from "./genome";
import { SOIL_CELLS } from "./layout";
import type { GardenState, Loose, Plant } from "./sim";
import { SPECIES } from "./species";

export const KEY = "garden:v1";

const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const r3 = (v: number) => Math.round(v * 1000) / 1000;

const genome = (g: unknown): Genome | null => {
  const o = g as Genome;
  if (!o || typeof o !== "object" || !(o.sp in SPECIES) || (o.mix !== null && !(o.mix in SPECIES))) return null;
  if (![o.hue, o.tall, o.thirst, o.sun, o.night, o.glow, o.seed].every(num)) return null;
  return { sp: o.sp, mix: o.mix, hue: o.hue, tall: o.tall, thirst: o.thirst, sun: o.sun, night: o.night, glow: o.glow, seed: o.seed };
};

const plantOf = (p: unknown): Plant | null => {
  const o = p as Plant;
  const g = genome(o?.g);
  if (!g || ![o.id, o.x, o.z, o.growth, o.health, o.dry, o.rot, o.dead, o.shoots, o.shootT, o.cuts, o.bloomT, o.fruit, o.seeded].every(num)) return null;
  return { ...o, g, donor: o.donor ? genome(o.donor) : null, capped: o.capped === true };
};

const looseOf = (l: unknown): Loose | null => {
  const o = l as Loose;
  const g = genome(o?.g);
  if (!g || (o.kind !== "seed" && o.kind !== "cutting") || ![o.id, o.x, o.y, o.z, o.t, o.age].every(num)) return null;
  return { id: o.id, kind: o.kind, g, x: o.x, y: o.y, z: o.z, t: o.t, age: o.age };
};

export function decode(text: string | null): GardenState | null {
  if (!text) return null;
  let raw: GardenState;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (raw?.v !== 1 || ![raw.born, raw.last, raw.seen, raw.rng, raw.seq, raw.mist].every(num)) return null;
  const cells = (a: unknown) => (Array.isArray(a) && a.length === SOIL_CELLS.length && a.every(num) ? (a as number[]) : null);
  const water = cells(raw.water);
  const food = cells(raw.food);
  if (!water || !food || !Array.isArray(raw.plants) || !Array.isArray(raw.loose)) return null;
  const list = <T>(a: unknown[], f: (x: unknown) => T | null) => a.map(f).filter((x): x is T => x !== null);
  const days = (a: unknown) => (Array.isArray(a) ? a.filter(num) : []);
  return {
    v: 1,
    born: raw.born,
    last: raw.last,
    seen: raw.seen,
    rng: raw.rng | 0,
    seq: raw.seq,
    plants: list(raw.plants, plantOf),
    loose: list(raw.loose, looseOf),
    water,
    food,
    found: Array.isArray(raw.found) ? raw.found.filter((f): f is string => typeof f === "string") : [],
    days: days(raw.days),
    care: days(raw.care),
    mist: raw.mist,
    pouch: raw.pouch ? genome(raw.pouch) : null,
  };
}

export function encode(s: GardenState) {
  const plants = s.plants.map((p) => ({ ...p, x: r3(p.x), z: r3(p.z), growth: r3(p.growth), health: r3(p.health), dry: r3(p.dry), rot: r3(p.rot), shootT: r3(p.shootT), cuts: r3(p.cuts), bloomT: r3(p.bloomT) }));
  const loose = s.loose.map((l) => ({ ...l, x: r3(l.x), y: r3(l.y), z: r3(l.z), t: r3(l.t), age: r3(l.age) }));
  return JSON.stringify({ ...s, plants, loose, water: s.water.map(r3), food: s.food.map(r3) });
}

export interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const load = (store: Store) => decode(store.getItem(KEY));
export const store = (st: Store, s: GardenState) => st.setItem(KEY, encode(s));
