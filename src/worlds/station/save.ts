import type { V3 } from "./layout";
import { LOADS, type Load } from "./power";

const KEY = "station:v1";

export interface Progress {
  airlock: boolean;
  pried: boolean;
  bay: boolean;
  on: Load[];
  spot: { pos: V3; yaw: number } | null;
  loose: Record<string, number[]>;
  seen: boolean;
}

export const emptyProgress = (): Progress => ({ airlock: false, pried: false, bay: false, on: [], spot: null, loose: {}, seen: false });

const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

export function decodeProgress(text: string | null): Progress {
  const out = emptyProgress();
  if (!text) return out;
  try {
    const raw = JSON.parse(text);
    out.airlock = raw.airlock === true;
    out.pried = raw.pried === true;
    out.bay = raw.bay === true;
    out.on = Array.isArray(raw.on) ? LOADS.filter((l) => raw.on.includes(l)) : [];
    const spot = raw.spot;
    out.seen = raw.seen === true;
    if (raw.loose && typeof raw.loose === "object")
      for (const [k, v] of Object.entries(raw.loose)) if (Array.isArray(v) && (v.length === 7 || v.length === 8) && v.every(finite)) out.loose[k] = v;
    if (spot && Array.isArray(spot.pos) && spot.pos.length === 3 && spot.pos.every(finite) && finite(spot.yaw)) out.spot = { pos: [spot.pos[0], spot.pos[1], spot.pos[2]], yaw: spot.yaw };
  } catch {
    return emptyProgress();
  }
  return out;
}

export const loadProgress = () => decodeProgress(localStorage.getItem(KEY));
export const storeProgress = (p: Progress) => localStorage.setItem(KEY, JSON.stringify(p));
export const clearProgress = () => localStorage.removeItem(KEY);
