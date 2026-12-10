import { LOADS, type Load } from "./power";

const KEY = "station:v1";

export interface Progress {
  airlock: boolean;
  pried: boolean;
  bay: boolean;
  on: Load[];
}

export const emptyProgress = (): Progress => ({ airlock: false, pried: false, bay: false, on: [] });

export function decodeProgress(text: string | null): Progress {
  const out = emptyProgress();
  if (!text) return out;
  try {
    const raw = JSON.parse(text);
    out.airlock = raw.airlock === true;
    out.pried = raw.pried === true;
    out.bay = raw.bay === true;
    out.on = Array.isArray(raw.on) ? LOADS.filter((l) => raw.on.includes(l)) : [];
  } catch {
    return emptyProgress();
  }
  return out;
}

export const loadProgress = () => decodeProgress(localStorage.getItem(KEY));
export const storeProgress = (p: Progress) => localStorage.setItem(KEY, JSON.stringify(p));
