import type { V3 } from "./layout";
import { LOADS, type Load } from "./power";

const KEY = "station:v1";

export interface Progress {
  airlock: boolean;
  pried: boolean;
  bay: boolean;
  on: Load[];
  spot: { pos: V3; yaw: number } | null;
}

export const emptyProgress = (): Progress => ({ airlock: false, pried: false, bay: false, on: [], spot: null });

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
    if (spot && Array.isArray(spot.pos) && spot.pos.length === 3 && spot.pos.every(finite) && finite(spot.yaw)) out.spot = { pos: [spot.pos[0], spot.pos[1], spot.pos[2]], yaw: spot.yaw };
  } catch {
    return emptyProgress();
  }
  return out;
}

export const loadProgress = () => decodeProgress(localStorage.getItem(KEY));
export const storeProgress = (p: Progress) => localStorage.setItem(KEY, JSON.stringify(p));
