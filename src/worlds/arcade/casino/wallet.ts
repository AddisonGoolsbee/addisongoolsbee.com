export const COINS_KEY = "arcade:coins:purse";
export const BROKE_KEY = "arcade:coins:broke-at";
export const START = 20;
export const STAKE = 5;
export const WAIT = 60_000;
export const MAX_BET = 5;

export interface Purse {
  coins(): number;
  take(n: number): boolean;
  give(n: number): void;
  refillIn(): number | null;
}

export function createPurse(storage: Storage, clock: () => number = Date.now): Purse {
  const read = () => {
    const v = storage.getItem(COINS_KEY);
    return v === null ? START : Math.max(0, Math.floor(Number(v)) || 0);
  };
  const write = (n: number) => storage.setItem(COINS_KEY, String(n));
  return {
    coins: read,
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
      if (have > 0) {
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
