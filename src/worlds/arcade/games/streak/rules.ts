import { rankValue, type Card } from "../../../../vendor/chipstack/videopoker/cards";

export const EDGE = 0.96;

export function odds(rest: readonly Card[], current: Card) {
  const v = rankValue(current.rank);
  const higher = rest.filter((c) => rankValue(c.rank) > v).length;
  const lower = rest.filter((c) => rankValue(c.rank) < v).length;
  const live = higher + lower;
  const price = (n: number) => (n ? Math.floor((EDGE * live * 100) / n) / 100 : 0);
  return { higher: price(higher), lower: price(lower) };
}

export type Call = "higher" | "lower";

export function judge(current: Card, next: Card, call: Call) {
  const d = rankValue(next.rank) - rankValue(current.rank);
  if (d === 0) return "same" as const;
  return (d > 0) === (call === "higher") ? ("right" as const) : ("wrong" as const);
}
