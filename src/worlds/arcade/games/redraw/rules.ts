import { rankValue, type Card } from "../../../../vendor/chipstack/videopoker/cards";
import { evaluateHand, type HandRank } from "../../../../vendor/chipstack/videopoker/evaluate";
import { payMultiplier } from "../../../../vendor/chipstack/videopoker/paytable";

const CATEGORY: Record<HandRank, number> = {
  high: 0,
  jacks: 1,
  twoPair: 2,
  trips: 3,
  straight: 4,
  flush: 5,
  fullHouse: 6,
  quads: 7,
  straightFlush: 8,
  royalFlush: 8,
};

export const NAMES = ["High card", "Pair", "Two pair", "Three of a kind", "Straight", "Flush", "Full house", "Four of a kind", "Straight flush"];

const groups = (cards: Card[]) => {
  const counts = new Map<number, number>();
  for (const c of cards) counts.set(rankValue(c.rank), (counts.get(rankValue(c.rank)) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
};

export function strength(cards: Card[]) {
  const g = groups(cards);
  const rank = evaluateHand(cards);
  const category = rank === "high" && g[0][1] === 2 ? 1 : CATEGORY[rank];
  const values = g.map(([v]) => v);
  const wheel = (category === 4 || category === 8) && values[0] === 14 && values[1] === 5;
  return [category, ...(wheel ? [5, 4, 3, 2, 1] : values)];
}

export function compare(a: Card[], b: Card[]) {
  const x = strength(a);
  const y = strength(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
}

export function dealerHolds(cards: Card[]) {
  const [category] = strength(cards);
  if (category >= 4) return cards.map(() => true);
  const g = groups(cards);
  if (g[0][1] >= 2) return cards.map((c) => g.some(([v, n]) => n >= 2 && v === rankValue(c.rank)));
  const suits = new Map<string, number>();
  for (const c of cards) suits.set(c.suit, (suits.get(c.suit) ?? 0) + 1);
  const flush = [...suits].find(([, n]) => n === 4)?.[0];
  if (flush) return cards.map((c) => c.suit === flush);
  const top = [...cards].sort((a, b) => rankValue(b.rank) - rankValue(a.rank)).slice(0, 2).filter((c) => rankValue(c.rank) >= 11);
  return cards.map((c) => top.includes(c));
}

export function payout(player: Card[], dealer: Card[], bet: number) {
  const diff = compare(player, dealer);
  if (diff < 0) return 0;
  if (diff === 0) return bet;
  return bet * (1 + Math.max(1, payMultiplier(evaluateHand(player), 1)));
}
