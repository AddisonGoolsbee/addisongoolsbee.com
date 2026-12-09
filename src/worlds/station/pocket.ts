export interface StationItem {
  id: string;
  name: string;
  note: string;
}

export const ITEMS = {
  fuse: { id: "station-fuse", name: "Spare fuse", note: "Ceramic, warm, taped behind a panel by someone who expected to need it." },
  ration: { id: "station-ration", name: "Ration bar", note: "Flavour: 'Orbit'. Half eaten, and not by a person." },
  pearl: { id: "station-pearl", name: "Moon pearl", note: "The lodger made this. It glows a little when nobody is looking." },
  chart: { id: "station-chart", name: "Star chart", note: "Hand inked. One star is circled twice and labelled 'MISSING?'" },
  star: { id: "station-star", name: "Gold star", note: "Caught in the telescope where the chart said a star should be." },
  sticker: { id: "station-sticker", name: "Dizzy sticker", note: "Awarded for standing on every side of one room." },
} satisfies Record<string, StationItem>;

export type ItemKey = keyof typeof ITEMS;

export interface Pocket {
  has(key: ItemKey): boolean;
  give(key: ItemKey): void;
  take(key: ItemKey): void;
  subscribe(fn: () => void): () => void;
}

const KEY = "station:pocket";

export function localPocket(storage: Storage): Pocket {
  const listeners = new Set<() => void>();
  const read = (): ItemKey[] => {
    const raw = JSON.parse(storage.getItem(KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((k): k is ItemKey => typeof k === "string" && k in ITEMS) : [];
  };
  const write = (keys: ItemKey[]) => {
    storage.setItem(KEY, JSON.stringify(keys));
    listeners.forEach((fn) => fn());
  };
  return {
    has: (key) => read().includes(key),
    give: (key) => {
      const keys = read();
      if (!keys.includes(key)) write([...keys, key]);
    },
    take: (key) => write(read().filter((k) => k !== key)),
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
