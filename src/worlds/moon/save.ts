import type { V3 } from "./vec";

const KEY = "moon:v1";
const MUTE = "moon:muted";
export const SAVED_PRINTS = 480;

export interface Mark {
  pos: V3;
  fwd: V3;
}

export interface Saved {
  prints: Mark[];
  flag: Mark | null;
}

const pack = (m: Mark) => [...m.pos, ...m.fwd].map((n) => Math.round(n * 100) / 100);
const unpack = (a: number[]): Mark => ({ pos: [a[0], a[1], a[2]], fwd: [a[3], a[4], a[5]] });
const valid = (a: unknown): a is number[] => Array.isArray(a) && a.length === 6 && a.every((n) => Number.isFinite(n));

export function encode(s: Saved) {
  return JSON.stringify({ prints: s.prints.slice(-SAVED_PRINTS).map(pack), flag: s.flag && pack(s.flag) });
}

export function decode(text: string | null): Saved {
  const empty: Saved = { prints: [], flag: null };
  if (!text) return empty;
  try {
    const raw = JSON.parse(text);
    return {
      prints: Array.isArray(raw.prints) ? raw.prints.filter(valid).map(unpack) : [],
      flag: valid(raw.flag) ? unpack(raw.flag) : null,
    };
  } catch {
    return empty;
  }
}

export const load = () => decode(localStorage.getItem(KEY));
export const store = (s: Saved) => localStorage.setItem(KEY, encode(s));
export const loadMuted = () => localStorage.getItem(MUTE) === "1";
export const storeMuted = (m: boolean) => localStorage.setItem(MUTE, m ? "1" : "0");
