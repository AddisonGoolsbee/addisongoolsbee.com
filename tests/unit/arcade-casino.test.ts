import { describe, expect, it } from "vitest";
import { BROKE_KEY, COINS_KEY, createPurse, START, STAKE, WAIT } from "../../src/worlds/arcade/casino/wallet";
import { createRng } from "../../src/worlds/arcade/casino/rng";
import { PICTURES, rankOf } from "../../src/worlds/arcade/casino/glyphs";

const store = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    m,
  } as unknown as Storage & { m: Map<string, string> };
};

describe("coin purse", () => {
  it("starts every visitor on the same purse and shares it through one key", () => {
    const s = store();
    expect(createPurse(s).coins()).toBe(START);
    expect(createPurse(s).take(7)).toBe(true);
    expect(createPurse(s).coins()).toBe(START - 7);
    expect(s.m.get(COINS_KEY)).toBe(String(START - 7));
  });

  it("never takes more than you hold and ignores bad amounts", () => {
    const p = createPurse(store());
    expect(p.take(START + 1)).toBe(false);
    expect(p.take(0)).toBe(false);
    expect(p.take(Number.NaN)).toBe(false);
    p.give(-5);
    expect(p.coins()).toBe(START);
  });

  it("drops a small stake back in only after the wait once you are broke", () => {
    const s = store();
    let now = 1_000;
    const p = createPurse(s, () => now);
    expect(p.refillIn()).toBeNull();
    p.take(START);
    expect(p.refillIn()).toBe(WAIT);
    now += WAIT - 1;
    expect(p.refillIn()).toBe(1);
    expect(p.coins()).toBe(0);
    now += 1;
    expect(p.refillIn()).toBeNull();
    expect(p.coins()).toBe(STAKE);
    expect(s.m.has(BROKE_KEY)).toBe(false);
  });

  it("clears a stale broke mark when coins come back", () => {
    const s = store();
    s.setItem(BROKE_KEY, "0");
    expect(createPurse(s, () => 5).refillIn()).toBeNull();
    expect(s.m.has(BROKE_KEY)).toBe(false);
  });

  it("ranks six pictures low to high", () => {
    expect(PICTURES.map(rankOf)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("shuffles the same way from the same seed and evenly over many", () => {
    expect(createRng(7).shuffle([1, 2, 3, 4, 5])).toEqual(createRng(7).shuffle([1, 2, 3, 4, 5]));
    const rng = createRng("even");
    const first = new Array(6).fill(0);
    for (let i = 0; i < 60_000; i++) first[rng.shuffle([0, 1, 2, 3, 4, 5])[0]]++;
    for (const n of first) expect(Math.abs(n - 10_000)).toBeLessThan(400);
  });
});
