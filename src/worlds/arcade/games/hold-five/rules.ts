import type { Rng } from "../../../../vendor/chipstack/lib/rng";
import { PICTURES, rankOf, type Picture } from "../../casino/glyphs";

export const COPIES = 5;
export const HANDS = ["Nothing", "One pair", "Two pairs", "Three of a kind", "Full house", "Four of a kind", "Five of a kind"];
export const PAYS = [0, 2, 3, 4, 6, 8, 16];
export const capFor = (streak: number) => Math.min(5, 2 + streak);

export const shuffled = (rng: Rng): Picture[] => rng.shuffle(PICTURES.flatMap((p) => Array<Picture>(COPIES).fill(p)));

const groups = (cards: Picture[]) => {
  const counts = new Map<number, number>();
  for (const c of cards) counts.set(rankOf(c), (counts.get(rankOf(c)) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
};

const SHAPES: Record<string, number> = { "5": 6, "41": 5, "32": 4, "311": 3, "221": 2, "2111": 1 };

export function strength(cards: Picture[]) {
  const g = groups(cards);
  return [SHAPES[g.map(([, n]) => n).join("")] ?? 0, ...g.map(([r]) => r)];
}

export function compare(a: Picture[], b: Picture[]) {
  const x = strength(a);
  const y = strength(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? -1) !== (y[i] ?? -1)) return (x[i] ?? -1) - (y[i] ?? -1);
  return 0;
}

export function dealerHolds(cards: Picture[]) {
  const g = groups(cards);
  if (g[0][1] >= 2) return cards.map((c) => g.some(([r, n]) => n >= 2 && r === rankOf(c)));
  const top = g[0][0];
  return cards.map((c) => top >= 4 && rankOf(c) === top);
}

export function payout(you: Picture[], house: Picture[], bet: number) {
  const d = compare(you, house);
  return d > 0 ? bet * PAYS[strength(you)[0]] : d === 0 ? bet : 0;
}
