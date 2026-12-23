import { SPOTS, type Spot } from "./catalog";

export const REACHED_KEY = "hidden:reached";

const listeners = new Set<(id: string) => void>();

function read(): string[] {
  const raw = window.localStorage.getItem(REACHED_KEY);
  const list: unknown = raw ? JSON.parse(raw) : [];
  return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [];
}

export const reachedIds = () => read();
export const isReached = (id: string) => read().includes(id);

export function markReached(id: string) {
  const list = read();
  if (list.includes(id)) return false;
  list.push(id);
  window.localStorage.setItem(REACHED_KEY, JSON.stringify(list));
  listeners.forEach((fn) => fn(id));
  return true;
}

export function onReached(fn: (id: string) => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

export interface SpotStatus extends Spot {
  reached: boolean;
}

export const spotStatus = (): SpotStatus[] => {
  const got = read();
  return SPOTS.map((s) => ({ ...s, reached: got.includes(s.id) }));
};

export interface HiddenZone {
  center: number[];
  size: number[];
  find: number[];
  world: string;
}

declare global {
  interface Window {
    __hidden?: { list(): SpotStatus[]; table(): void; reset(): void; zones: Map<string, HiddenZone> };
  }
}

if (import.meta.env.DEV) {
  window.__hidden = {
    list: spotStatus,
    table: () => console.table(spotStatus().map(({ id, world, reached, seen, route }) => ({ id, world, reached, seen, route }))),
    reset: () => window.localStorage.removeItem(REACHED_KEY),
    zones: new Map(),
  };
}
