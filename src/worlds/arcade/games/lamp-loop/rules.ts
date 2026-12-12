import { PICTURES, type Picture } from "../../casino/glyphs";

export const RING: readonly Picture[] = ["crystal", "saucer", "comet", "saucer", "moon", "comet", "saucer", "rocket", "planet", "saucer", "moon", "comet", "rocket", "comet", "saucer", "moon"];
export const CORNERS = [0, 4, 8, 12] as const;
export const SIDES = ["top", "right", "bottom", "left"] as const;
export type Side = (typeof SIDES)[number];
export type Spot = { kind: "side"; side: Side } | { kind: "corner"; cell: number } | { kind: "picture"; p: Picture };

export const SIDE_PAY = 3;
export const CORNER_PAY = 15;
export const PICTURE_PAY: Record<Picture, number> = { saucer: 3, comet: 4, moon: 5, rocket: 7, planet: 15, crystal: 15 };

export const cellAt = (i: number): [number, number] => (i < 4 ? [i, 0] : i < 8 ? [4, i - 4] : i < 12 ? [12 - i, 4] : [0, 16 - i]);

export const sideOf = (side: Side, cell: number) => {
  const k = SIDES.indexOf(side) * 4;
  return cell === (k + 4) % 16 || (cell >= k && cell < k + 4);
};

export const keyOf = (s: Spot) => (s.kind === "side" ? `side:${s.side}` : s.kind === "corner" ? `corner:${s.cell}` : `picture:${s.p}`);

export function wins(s: Spot, cell: number) {
  if (s.kind === "side") return sideOf(s.side, cell) ? SIDE_PAY : 0;
  if (s.kind === "corner") return s.cell === cell ? CORNER_PAY : 0;
  return RING[cell] === s.p ? PICTURE_PAY[s.p] : 0;
}

export const payout = (bets: readonly { spot: Spot; coins: number }[], cell: number) => bets.reduce((sum, b) => sum + b.coins * wins(b.spot, cell), 0);

export const spotsFor = () => [...SIDES.map((side) => ({ kind: "side", side }) as Spot), ...CORNERS.map((cell) => ({ kind: "corner", cell }) as Spot), ...PICTURES.map((p) => ({ kind: "picture", p }) as Spot)];
