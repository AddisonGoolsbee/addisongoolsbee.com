import type { Use } from "./types";

export interface Situation {
  held: string | null;
  world: string;
  places: ReadonlySet<string>;
  has: (id: string) => boolean;
}

const specificity = (u: Use) => (u.place ? 4 : 0) + (u.world ? 2 : 0) + (u.with ? 1 : 0);

export function matchUse(uses: readonly Use[], s: Situation): Use | undefined {
  if (!s.held) return undefined;
  let best: Use | undefined;
  for (const u of uses) {
    if (u.item !== s.held) continue;
    if (u.world && u.world !== s.world) continue;
    if (u.place && !s.places.has(u.place)) continue;
    if (u.with && !s.has(u.with)) continue;
    if (!best || specificity(u) > specificity(best)) best = u;
  }
  return best;
}

export const consumes = (u: Use) => !u.keep && !!(u.makes || u.unlock);

type Pair = Omit<Use, "item" | "with" | "keep" | "keepWith">;

export const pair = (a: string, b: string, rule: Pair, keep: string[] = []): Use[] =>
  [
    [a, b],
    [b, a],
  ].map(([item, other]) => ({ ...rule, item, with: other, keep: keep.includes(item) || undefined, keepWith: keep.includes(other) || undefined }));
