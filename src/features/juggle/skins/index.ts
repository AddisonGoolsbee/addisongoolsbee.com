import type { Skin } from "./types";

const FIRST = ["planets", "balls"];
const rank = (s: Skin) => (FIRST.includes(s.id) ? FIRST.indexOf(s.id) : FIRST.length);

const found = import.meta.glob<{ default: Skin }>(["./*.ts", "!./index.ts", "!./types.ts"], { eager: true });

export const SKINS: readonly Skin[] = Object.values(found)
  .map((m) => m.default)
  .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));

export function skinById(id: string) {
  const skin = SKINS.find((s) => s.id === id);
  if (!skin) throw new Error(`No juggle skin ${id}`);
  return skin;
}

export type { Skin };
