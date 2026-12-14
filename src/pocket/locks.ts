import { createEffect, createRoot, createSignal, on } from "solid-js";
import type { LockShape } from "../engine/props/lockShapes";
import { hasKey, keys, type Key } from "../secrets/keys";
import { pocket } from ".";
import type { ItemDef } from "./types";

export interface LockDef {
  id: string;
  world: string;
  shape: LockShape;
  key?: Key;
  item?: string;
  record?: string;
  passKey?: Key;
}

export const LOCKS: readonly LockDef[] = [
  { id: "moon-hatch", world: "moon", key: "vault", shape: "circle" },
  { id: "moon-pad", world: "moon", key: "galaxy", shape: "star" },
  { id: "moon-loft", world: "moon", item: "moon-key", shape: "diamond", record: "moon-stage-door", passKey: "backstage" },
  { id: "vault-freight", world: "vault", key: "arcade", shape: "triangle" },
  { id: "arcade-freight", world: "arcade", key: "vault", shape: "circle" },
  { id: "arcade-launch", world: "arcade", key: "galaxy", shape: "star" },
  { id: "stage-door", world: "home", key: "moon", shape: "crescent" },
];

const BY_ID = new Map(LOCKS.map((l) => [l.id, l]));

export const SPARE = "spare-key";

export const keyItem = (k: Key) => `key:${k}`;

const KEY_NAMES: Partial<Record<Key, { name: string; blurb: string }>> = {
  vault: { name: "Hatch Key", blurb: "Heavy, round at the top, and cold, like it came from somewhere underground." },
  galaxy: { name: "Launch Key", blurb: "Star shaped at the top. It hums a little when you point it at the sky." },
  arcade: { name: "Freight Key", blurb: "A triangle of brass stamped with a coin slot." },
  moon: { name: "Moon Key", blurb: "Crescent shaped at the top, and dusty in the grooves." },
};

const shapeFor = (k: Key) => LOCKS.find((l) => l.key === k)!.shape;

export const KEY_ITEMS: ItemDef[] = (Object.keys(KEY_NAMES) as Key[]).map((k) => ({ id: keyItem(k), ...KEY_NAMES[k]!, model: `key-${shapeFor(k)}` }));

export const lockDef = (id: string) => BY_ID.get(id);
export const lockItem = (id: string) => {
  const d = BY_ID.get(id)!;
  return d.item ?? keyItem(d.key!);
};

const STORE = "locks";
let raw: string | null | undefined;
let open = new Set<string>();
const read = () => {
  const now = localStorage.getItem(STORE);
  if (now === raw) return open;
  raw = now;
  try {
    const data = now ? (JSON.parse(now) as { v?: unknown; open?: unknown }) : null;
    open = new Set(data?.v === 1 && Array.isArray(data.open) ? data.open.filter((x): x is string => typeof x === "string" && BY_ID.has(x)) : []);
  } catch {
    open = new Set();
  }
  return open;
};

const [version, setVersion] = createSignal(0);
export const locksVersion = version;

export function lockOpen(id: string) {
  const d = BY_ID.get(id);
  if (!d) return false;
  if (d.passKey && hasKey(d.passKey)) return true;
  return d.record ? pocket.found(d.record) : read().has(id);
}

export function syncKeys() {
  for (const k of Object.keys(KEY_NAMES) as Key[]) {
    const item = keyItem(k);
    const want = hasKey(k) && LOCKS.some((l) => l.key === k && !lockOpen(l.id));
    if (want && !pocket.has(item)) pocket.give(item);
    else if (!want && pocket.has(item)) pocket.take(item);
  }
}

function markOpen(d: LockDef, spent?: string) {
  if (d.record) pocket.unlock(d.record);
  else {
    const next = new Set(read()).add(d.id);
    localStorage.setItem(STORE, JSON.stringify({ v: 1, open: [...next] }));
  }
  if (spent) pocket.take(spent);
  syncKeys();
  setVersion((n) => n + 1);
}

export function release(id: string) {
  const d = BY_ID.get(id)!;
  if (!lockOpen(id)) markOpen(d);
}

const opens = (id: string, held: string | null) => !!held && (held === lockItem(id) || held === SPARE);

export const fits = (id: string) => !lockOpen(id) && opens(id, pocket.held());

export type Attempt = "open" | "wrong" | "empty" | "done";

export function attempt(id: string): Attempt {
  const d = BY_ID.get(id)!;
  if (lockOpen(id)) return "done";
  const held = pocket.held();
  if (!held) return "empty";
  if (!opens(id, held)) return "wrong";
  markOpen(d, held === SPARE ? SPARE : d.item);
  return "open";
}

export const carriesKey = (id: string) => !lockOpen(id) && pocket.has(lockItem(id));

pocket.register({ items: KEY_ITEMS, holds: [...LOCKS.map((l) => lockItem(l.id)), SPARE] });

window.addEventListener("storage", (e) => {
  if (e.key === STORE || e.key === null) {
    raw = undefined;
    syncKeys();
    setVersion((n) => n + 1);
  }
});

createRoot(() => createEffect(on(keys, () => syncKeys())));
pocket.on("change", () => setVersion((n) => n + 1));
