export const CHIPS_KEY = "arcade:casino:chips";
export const BROKE_KEY = "arcade:casino:broke-at";
export const START = 500;
export const STAKE = 100;
export const WAIT = 90_000;
export const BETS = [5, 10, 25, 50, 100, 250, 500] as const;
export const MIN_BET = BETS[0];

export interface Wallet {
  chips(): number;
  take(n: number): boolean;
  give(n: number): void;
  refillIn(): number | null;
}

export function createWallet(storage: Storage, clock: () => number = Date.now): Wallet {
  const read = () => {
    const v = storage.getItem(CHIPS_KEY);
    return v === null ? START : Math.max(0, Math.floor(Number(v)) || 0);
  };
  const write = (n: number) => storage.setItem(CHIPS_KEY, String(n));
  return {
    chips: read,
    take(n) {
      const have = read();
      if (!(n > 0) || n > have) return false;
      write(have - Math.floor(n));
      return true;
    },
    give(n) {
      if (n > 0) write(read() + Math.floor(n));
    },
    refillIn() {
      const have = read();
      if (have >= MIN_BET) {
        storage.removeItem(BROKE_KEY);
        return null;
      }
      const now = clock();
      const since = storage.getItem(BROKE_KEY);
      if (since === null) {
        storage.setItem(BROKE_KEY, String(now));
        return WAIT;
      }
      const left = Number(since) + WAIT - now;
      if (left > 0) return left;
      write(have + STAKE);
      storage.removeItem(BROKE_KEY);
      return null;
    },
  };
}

export function clampBet(want: number, chips: number) {
  let best: number = MIN_BET;
  for (const b of BETS) if (b <= want && b <= chips) best = b;
  return best;
}
