import { createSignal } from "solid-js";
import type { EdgeId, Place } from "../engine/portals";

export const KEYS = [
  "moon",
  "projects",
  "arcade",
  "cord",
  "backstage",
  "party",
  "tab",
  "vault",
  "galaxy",
  "station",
  "lab",
  "desk",
  "lost",
  "inside",
  "lighthouse",
  "ringline",
  "drive-in",
  "juggle",
  "jugs",
  "forage",
] as const;

export type Key = (typeof KEYS)[number];

export const KEYS_STORE = "keys";

const isKey = (k: unknown): k is Key => typeof k === "string" && (KEYS as readonly string[]).includes(k);

export function parseKeys(raw: string | null): Key[] {
  if (!raw) return [];
  try {
    const data = JSON.parse(raw) as { v?: unknown; keys?: unknown };
    return data?.v === 1 && Array.isArray(data.keys) ? [...new Set(data.keys.filter(isKey))] : [];
  } catch {
    return [];
  }
}

const read = () => new Set(parseKeys(localStorage.getItem(KEYS_STORE)));
const [held, setHeldSignal] = createSignal<ReadonlySet<Key>>(read());
const setHeld = (k: ReadonlySet<Key>) => {
  document.documentElement.dataset.keys = [...k].join(" ");
  setHeldSignal(k);
};
setHeld(held());

window.addEventListener("storage", (e) => {
  if (e.key === KEYS_STORE || e.key === null) setHeld(read());
});

const write = (keys: ReadonlySet<Key>) => {
  localStorage.setItem(KEYS_STORE, JSON.stringify({ v: 1, keys: [...keys] }));
  setHeld(keys);
};

export const keys = held;
export const hasKey = (k: Key) => held().has(k);

export function grant(...ks: Key[]) {
  const now = held();
  const fresh = ks.filter((k) => !now.has(k));
  if (fresh.length) write(new Set([...now, ...fresh]));
  return fresh;
}

export function forgetKeys() {
  localStorage.removeItem(KEYS_STORE);
  setHeld(new Set<Key>());
}

export const EDGE_ENDS: Record<EdgeId, { from: Place; to: Place }> = {
  "home-moon": { from: "home", to: "moon" },
  "home-ring": { from: "home", to: "projects" },
  "home-hall": { from: "home", to: "trophies" },
  "home-berry": { from: "home", to: "arcade" },
  "stage-door": { from: "backstage", to: "moon" },
  shaft: { from: "moon", to: "vault" },
  "moon-pad": { from: "moon", to: "galaxy" },
  freight: { from: "vault", to: "arcade" },
  pod: { from: "station", to: "moon" },
  "station-dock": { from: "galaxy", to: "station" },
  "station-undock": { from: "station", to: "galaxy" },
  lab: { from: "station", to: "lab" },
  "berry-launch": { from: "arcade", to: "galaxy" },
  "berry-land": { from: "galaxy", to: "arcade" },
  ring: { from: "galaxy", to: "projects" },
  card: { from: "galaxy", to: "home" },
  jug: { from: "station", to: "inside" },
  "mouse-hole": { from: "backstage", to: "desk" },
  "claim-tag": { from: "notFound", to: "lost" },
  beacon: { from: "moon", to: "lighthouse" },
  headlamp: { from: "station", to: "ringline" },
  "last-stop": { from: "ringline", to: "lighthouse" },
  comet: { from: "lighthouse", to: "drive-in" },
  hall: { from: "galaxy", to: "trophies" },
  "hall-door": { from: "trophies", to: "galaxy" },
  "hall-well": { from: "trophies", to: "projects" },
  "neighbor-door": { from: "moon", to: "neighbor" },
  "neighbor-move": { from: "neighbor", to: "hush" },
};

const PLACE_KEY: Partial<Record<Place, Key>> = {
  moon: "moon",
  vault: "vault",
  arcade: "arcade",
  galaxy: "galaxy",
  station: "station",
  lab: "lab",
  projects: "projects",
  inside: "inside",
  desk: "desk",
  lost: "lost",
  lighthouse: "lighthouse",
  ringline: "ringline",
  "drive-in": "drive-in",
  backstage: "backstage",
};

export const placeKey = (place: Place) => PLACE_KEY[place];

export function crossing(edge: EdgeId, from: Place): Key | undefined {
  const e = EDGE_ENDS[edge];
  return placeKey(from === e.to ? e.from : e.to);
}

export const edgeOpen = (edge: EdgeId, from: Place) => {
  const k = crossing(edge, from);
  return !k || hasKey(k);
};

