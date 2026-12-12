import { describe, expect, it } from "vitest";
import { BROKE_KEY, CHIPS_KEY, clampBet, createWallet, START, STAKE, WAIT } from "../../src/worlds/arcade/casino/wallet";

const store = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    m,
  } as unknown as Storage & { m: Map<string, string> };
};

describe("casino wallet", () => {
  it("starts every visitor on the same stack and shares it through one key", () => {
    const s = store();
    expect(createWallet(s).chips()).toBe(START);
    expect(createWallet(s).take(120)).toBe(true);
    expect(createWallet(s).chips()).toBe(START - 120);
    expect(s.m.get(CHIPS_KEY)).toBe(String(START - 120));
  });

  it("never takes more than you hold and ignores bad amounts", () => {
    const w = createWallet(store());
    expect(w.take(START + 1)).toBe(false);
    expect(w.take(0)).toBe(false);
    expect(w.take(Number.NaN)).toBe(false);
    w.give(-5);
    expect(w.chips()).toBe(START);
  });

  it("gives a small stake back only after the wait once you are broke", () => {
    const s = store();
    let now = 1_000;
    const w = createWallet(s, () => now);
    w.take(START - 3);
    expect(w.refillIn()).toBe(WAIT);
    now += WAIT - 1;
    expect(w.refillIn()).toBe(1);
    expect(w.chips()).toBe(3);
    now += 1;
    expect(w.refillIn()).toBeNull();
    expect(w.chips()).toBe(3 + STAKE);
    expect(s.m.has(BROKE_KEY)).toBe(false);
  });

  it("clears a stale broke mark when the stack recovers", () => {
    const s = store();
    s.setItem(BROKE_KEY, "0");
    expect(createWallet(s, () => 5).refillIn()).toBeNull();
    expect(s.m.has(BROKE_KEY)).toBe(false);
  });

  it("clamps the bet to a step you can afford", () => {
    expect(clampBet(100, 1000)).toBe(100);
    expect(clampBet(100, 60)).toBe(50);
    expect(clampBet(500, 7)).toBe(5);
    expect(clampBet(30, 1000)).toBe(25);
  });
});
