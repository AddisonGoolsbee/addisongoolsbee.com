import { palette } from "../../../../palette";
import { settleAll, totalStake, type BetSpot, type PlacedBet, type PocketColor } from "../../../../vendor/chipstack/roulette/bets";
import { dozenSpots, evenMoneySpots } from "../../../../vendor/chipstack/roulette/board";

export const straight = (n: number): BetSpot => ({ id: `straight:${n}`, kind: "straight", numbers: [n], label: String(n) });

const [low, even, red, black, odd, high] = evenMoneySpots();
export const BOARD: { spot: BetSpot; label: string }[] = [
  { spot: low, label: "1–18" },
  { spot: high, label: "19–36" },
  { spot: even, label: "Even" },
  { spot: odd, label: "Odd" },
  { spot: red, label: "Rose" },
  { spot: black, label: "Night" },
  ...dozenSpots().map((spot, i) => ({ spot, label: `${i * 12 + 1}–${i * 12 + 12}` })),
];

export const POCKET: Record<PocketColor, string> = { red: palette.berry, black: palette.ink, green: palette["lagoon-deep"] };
export const NAME: Record<PocketColor, string> = { red: "Rose", black: "Night", green: "Zero" };

export function place(bets: PlacedBet[], spot: BetSpot, amount: number): PlacedBet[] {
  const found = bets.find((b) => b.spot.id === spot.id);
  if (found) return bets.map((b) => (b === found ? { spot, amount: b.amount + amount } : b));
  return [...bets, { spot, amount }];
}

export const settle = (bets: PlacedBet[], result: number) => ({ gross: settleAll(bets, result), staked: totalStake(bets) });
