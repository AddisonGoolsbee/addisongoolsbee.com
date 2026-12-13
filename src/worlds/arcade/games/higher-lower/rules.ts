import type { Rng } from "../../casino/rng";

export const RANKS = 9;
export const COPIES = 2;
export const HOLES = 1;
export const HOLE = 0;
export const RESHUFFLE = 6;
export const LADDER = [1, 1, 2, 3, 4, 5, 7, 9, 12, 16, 20, 25];
export const TOP = LADDER.length - 1;

export type Side = "higher" | "lower";

const FULL = [...Array.from({ length: RANKS * COPIES }, (_, i) => 1 + (i % RANKS)), ...Array<number>(HOLES).fill(HOLE)];
export const freshShoe = (rng: Rng) => rng.shuffle([...FULL]);

export function countsOf(shoe: readonly number[]) {
  const a = new Array<number>(RANKS + 1).fill(0);
  for (const c of shoe) a[c]++;
  return a;
}

export function odds(card: number, shoe: readonly number[]) {
  const a = countsOf(shoe);
  let higher = 0;
  let lower = 0;
  for (let r = 1; r <= RANKS; r++) {
    if (r > card) higher += a[r];
    if (r < card) lower += a[r];
  }
  const n = shoe.length || 1;
  return { higher: higher / n, lower: lower / n, same: a[card] / n };
}

export const wins = (side: Side, card: number, next: number) => next !== HOLE && (side === "higher" ? next > card : next < card);

export const potFor = (steps: number, stake: number) => stake * LADDER[Math.min(steps, TOP)];

export function values() {
  const V: number[][] = LADDER.map(() => new Array<number>(RANKS + 1).fill(0));
  for (let k = TOP; k >= 0; k--)
    for (let c = 1; c <= RANKS; c++) {
      if (k === TOP) {
        V[k][c] = LADDER[k];
        continue;
      }
      const shoe = [...FULL];
      shoe.splice(shoe.indexOf(c), 1);
      const a = countsOf(shoe);
      const o = odds(c, shoe);
      const side: Side = o.higher >= o.lower ? "higher" : "lower";
      let ev = 0;
      for (let r = 1; r <= RANKS; r++) if (wins(side, c, r)) ev += (a[r] / shoe.length) * V[k + 1][r];
      V[k][c] = k >= 1 ? Math.max(LADDER[k], ev) : ev;
    }
  return V;
}

export interface Player {
  side(card: number, shoe: readonly number[]): Side;
  bank(steps: number, card: number, shoe: readonly number[]): boolean;
}

const V = values();
const better = (card: number, shoe: readonly number[]): Side => {
  const o = odds(card, shoe);
  return o.higher >= o.lower ? "higher" : "lower";
};
const byFace = (card: number): Side => (card <= RANKS / 2 ? "higher" : "lower");

export const PLAYERS = {
  random: (rng: Rng): Player => ({ side: () => (rng.next() < 0.5 ? "higher" : "lower"), bank: () => rng.next() < 0.4 }),
  hunch: (): Player => ({ side: byFace, bank: (k) => k >= 2 }),
  face: (): Player => ({ side: byFace, bank: (k, c) => LADDER[k] >= V[k][c] }),
  counter: (): Player => ({
    side: better,
    bank(k, c, shoe) {
      const side = better(c, shoe);
      const a = countsOf(shoe);
      let ev = 0;
      for (let r = 1; r <= RANKS; r++) if (wins(side, c, r)) ev += (a[r] / shoe.length) * V[Math.min(k + 1, TOP)][r];
      return LADDER[k] >= ev;
    },
  }),
};

export function playRound(rng: Rng, shoe: number[], p: Player) {
  if (shoe.length < RESHUFFLE) shoe.splice(0, shoe.length, ...freshShoe(rng));
  let card = shoe.pop()!;
  while (card === HOLE) {
    if (!shoe.length) shoe.push(...freshShoe(rng));
    card = shoe.pop()!;
  }
  let steps = 0;
  for (;;) {
    const side = p.side(card, shoe);
    if (!shoe.length) return LADDER[steps];
    const next = shoe.pop()!;
    if (!wins(side, card, next)) return 0;
    steps++;
    card = next;
    if (steps >= TOP || shoe.length === 0 || p.bank(steps, card, shoe)) return LADDER[steps];
  }
}

export function returnOf(rng: Rng, p: Player, rounds: number) {
  const shoe: number[] = [];
  let back = 0;
  for (let i = 0; i < rounds; i++) back += playRound(rng, shoe, p);
  return back / rounds;
}
