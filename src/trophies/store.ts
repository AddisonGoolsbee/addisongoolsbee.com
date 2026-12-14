export const TROPHY_STORE = "trophies";

export interface Won {
  id: string;
  at: number;
}

export interface Saved {
  v: 1;
  won: Won[];
}

export interface TrophyStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const empty = (): Saved => ({ v: 1, won: [] });

const isWon = (w: unknown): w is Won => !!w && typeof w === "object" && typeof (w as Won).id === "string" && Number.isFinite((w as Won).at);

export function parse(raw: string | null): Saved {
  if (!raw) return empty();
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return empty();
  }
  if (!data || typeof data !== "object") return empty();
  const { v, won } = data as Record<string, unknown>;
  if (v !== 1 || !Array.isArray(won)) return empty();
  const seen = new Set<string>();
  return { v: 1, won: won.filter(isWon).filter((w) => !seen.has(w.id) && !!seen.add(w.id)).map(({ id, at }) => ({ id, at })) };
}

export const serialize = (saved: Saved) => JSON.stringify(saved);

export function createTrophyStore(storage: TrophyStorage, known: (id: string) => boolean) {
  const listeners = new Set<(id: string | null) => void>();
  const read = () => parse(storage.getItem(TROPHY_STORE)).won.filter((w) => known(w.id));
  const emit = (id: string | null) => listeners.forEach((fn) => fn(id));
  return {
    won: read,
    has: (id: string) => read().some((w) => w.id === id),
    count: () => read().length,
    award(id: string, now = Date.now()) {
      if (!known(id)) throw new Error(`no trophy called ${id}`);
      const saved = parse(storage.getItem(TROPHY_STORE));
      if (saved.won.some((w) => w.id === id)) return false;
      storage.setItem(TROPHY_STORE, serialize({ v: 1, won: [...saved.won, { id, at: now }] }));
      emit(id);
      return true;
    },
    reset() {
      storage.removeItem(TROPHY_STORE);
      emit(null);
    },
    changed: () => emit(null),
    on(fn: (id: string | null) => void) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
  };
}

export type TrophyStore = ReturnType<typeof createTrophyStore>;
