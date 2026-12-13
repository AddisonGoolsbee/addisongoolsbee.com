import type { Rng } from "../../casino/rng";
import { PICTURES, rankOf, type Picture } from "../../casino/glyphs";

export const COPIES = 5;
export const HANDS = ["High card", "One pair", "Two pairs", "Three of a kind", "Full house", "Four of a kind", "Five of a kind"];
export const PAYS = [1, 1, 1, 2, 2, 5, 10];

export const shuffled = (rng: Rng): Picture[] => rng.shuffle(PICTURES.flatMap((p) => Array<Picture>(COPIES).fill(p)));

const groups = (cards: readonly Picture[]) => {
  const counts = new Map<number, number>();
  for (const c of cards) counts.set(rankOf(c), (counts.get(rankOf(c)) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
};

const SHAPES: Record<string, number> = { "5": 6, "41": 5, "32": 4, "311": 3, "221": 2, "2111": 1 };

export function strength(cards: readonly Picture[]) {
  const g = groups(cards);
  return [SHAPES[g.map(([, n]) => n).join("")] ?? 0, ...g.map(([r]) => r)];
}

export const shapeOf = (cards: readonly Picture[]) => strength(cards)[0];

export function compare(a: readonly Picture[], b: readonly Picture[]) {
  const x = strength(a);
  const y = strength(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? -1) !== (y[i] ?? -1)) return (x[i] ?? -1) - (y[i] ?? -1);
  return 0;
}

export function houseHolds(cards: readonly Picture[]) {
  const g = groups(cards);
  return cards.map((c) => g.some(([r, n]) => n >= 2 && r === rankOf(c)));
}

export function bestHolds(cards: readonly Picture[]) {
  const g = groups(cards);
  const shape = shapeOf(cards);
  if (shape === 2 || shape === 4) return cards.map((c) => rankOf(c) === g[0][0]);
  if (g[0][1] >= 2) return houseHolds(cards);
  return cards.map((c) => rankOf(c) === g[0][0] && g[0][0] >= rankOf("planet"));
}

export const raiseWorth = (cards: readonly Picture[]) => shapeOf(cards) >= 3;

export function payout(you: readonly Picture[], house: readonly Picture[], stake: number) {
  const d = compare(you, house);
  return d > 0 ? stake * PAYS[shapeOf(you)] : d === 0 ? stake : 0;
}

export interface Strategy {
  raise(cards: readonly Picture[]): boolean;
  holds(cards: readonly Picture[]): boolean[];
}

export const NAIVE: Strategy = { raise: () => false, holds: houseHolds };
export const BEST: Strategy = { raise: raiseWorth, holds: bestHolds };
export const RANDOM = (rng: Rng): Strategy => ({ raise: () => rng.next() < 0.5, holds: (c) => c.map(() => rng.next() < 0.5) });

export function playHand(rng: Rng, s: Strategy, ante = 1) {
  const deck = shuffled(rng);
  const you = deck.splice(0, 5);
  const house = deck.splice(0, 5);
  const stake = s.raise(you) ? ante * 2 : ante;
  const keep = s.holds(you);
  const mine = you.map((c, i) => (keep[i] ? c : deck.pop()!));
  const hk = houseHolds(house);
  const theirs = house.map((c, i) => (hk[i] ? c : deck.pop()!));
  return { stake, gross: payout(mine, theirs, stake), shape: shapeOf(mine), d: Math.sign(compare(mine, theirs)) };
}

export function returnOf(rng: Rng, s: Strategy, hands: number) {
  let staked = 0;
  let back = 0;
  for (let i = 0; i < hands; i++) {
    const r = playHand(rng, s);
    staked += r.stake;
    back += r.gross;
  }
  return back / staked;
}
