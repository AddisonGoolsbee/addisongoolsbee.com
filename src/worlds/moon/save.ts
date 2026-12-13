import type { V3 } from "./vec";

const KEY = "moon:v1";
const MUTE = "moon:muted";
const HERE = "moon:here";
export const SAVED_PRINTS = 480;

export interface Mark {
  pos: V3;
  fwd: V3;
}

export interface Saved {
  prints: Mark[];
  flag: Mark | null;
  ride: Mark | null;
  pod: Mark | null;
  found: string[];
  seen: string[];
  best: number;
}

export interface Here extends Mark {
  pitch: number;
  hatch: boolean;
}

const round = (n: number) => Math.round(n * 100) / 100;
const pack = (m: Mark) => [...m.pos, ...m.fwd].map(round);
const unpack = (a: number[]): Mark => ({ pos: [a[0], a[1], a[2]], fwd: [a[3], a[4], a[5]] });
const valid = (a: unknown, n = 6): a is number[] => Array.isArray(a) && a.length === n && a.every((x) => Number.isFinite(x));
const words = (a: unknown) => (Array.isArray(a) ? a.filter((w): w is string => typeof w === "string") : []);
const parse = (text: string | null) => {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

export function encode(s: Saved) {
  return JSON.stringify({ prints: s.prints.slice(-SAVED_PRINTS).map(pack), flag: s.flag && pack(s.flag), ride: s.ride && pack(s.ride), pod: s.pod && pack(s.pod), found: s.found, seen: s.seen, best: round(s.best) });
}

export function decode(text: string | null): Saved {
  const raw = parse(text);
  return {
    prints: Array.isArray(raw?.prints) ? raw.prints.filter((a: unknown) => valid(a)).map(unpack) : [],
    flag: valid(raw?.flag) ? unpack(raw.flag) : null,
    ride: valid(raw?.ride) ? unpack(raw.ride) : null,
    pod: valid(raw?.pod) ? unpack(raw.pod) : null,
    found: words(raw?.found),
    seen: words(raw?.seen),
    best: Number.isFinite(raw?.best) && raw.best > 0 ? raw.best : 0,
  };
}

export function encodeHere(h: Here) {
  return JSON.stringify([...pack(h), round(h.pitch), h.hatch ? 1 : 0]);
}

export function decodeHere(text: string | null): Here | null {
  const raw = parse(text);
  if (!valid(raw, 8)) return null;
  return { ...unpack(raw), pitch: raw[6], hatch: raw[7] === 1 };
}

export const load = () => decode(localStorage.getItem(KEY));
export const store = (s: Saved) => localStorage.setItem(KEY, encode(s));
export const loadMuted = () => localStorage.getItem(MUTE) === "1";
export const storeMuted = (m: boolean) => localStorage.setItem(MUTE, m ? "1" : "0");
export const loadHere = () => decodeHere(sessionStorage.getItem(HERE));
export const storeHere = (h: Here) => sessionStorage.setItem(HERE, encodeHere(h));
