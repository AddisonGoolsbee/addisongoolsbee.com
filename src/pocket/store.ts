import type { Saved } from "./types";

export const STORE_KEY = "pocket";

export const empty = (): Saved => ({ v: 1, items: [], found: [], held: null });

const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every((v) => typeof v === "string");

export function parse(raw: string | null): Saved {
  if (!raw) return empty();
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return empty();
  }
  if (!data || typeof data !== "object") return empty();
  const { v, items, found, held, dropped } = data as Record<string, unknown>;
  if (v !== 1 || !strings(items) || !strings(found)) return empty();
  const owned = [...new Set(items)];
  const all = [...new Set([...found, ...owned])];
  return withDropped(
    {
      v: 1,
      items: owned,
      found: all,
      held: typeof held === "string" && owned.includes(held) ? held : null,
    },
    strings(dropped) ? dropped : [],
  );
}

export function withDropped(saved: Saved, dropped: string[]): Saved {
  const out = [...new Set(dropped)].filter((id) => !saved.found.includes(id));
  return out.length ? { ...saved, dropped: out } : saved;
}

export const serialize = (saved: Saved) => JSON.stringify(saved);
