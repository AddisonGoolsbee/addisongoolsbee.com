const KEY = "galaxy:v1";
const HERE = "galaxy:here";
const MUTE = "galaxy:muted";

export interface Saved {
  lit: string[];
  glints: string[];
  seen: string[];
  pieces: string[];
}

const words = (a: unknown) => (Array.isArray(a) ? a.filter((w): w is string => typeof w === "string") : []);

const parse = (text: string | null) => {
  if (!text) return null;
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
};

export function load(): Saved {
  const raw = parse(localStorage.getItem(KEY));
  return { lit: words(raw?.lit), glints: words(raw?.glints), seen: words(raw?.seen), pieces: words(raw?.pieces) };
}

export const store = (s: Saved) => localStorage.setItem(KEY, JSON.stringify(s));

export const loadHere = () => {
  const raw = parse(sessionStorage.getItem(HERE));
  return typeof raw?.planet === "string" ? raw.planet : null;
};

export const storeHere = (planet: string) => sessionStorage.setItem(HERE, JSON.stringify({ planet }));

export const loadMuted = () => localStorage.getItem(MUTE) === "1";
export const storeMuted = (m: boolean) => localStorage.setItem(MUTE, m ? "1" : "0");
