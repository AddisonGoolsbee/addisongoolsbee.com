// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { chain } from "../../src/pocket/chain";
import { createPocket } from "../../src/pocket/core";
import { STATION_DEFS } from "../../src/worlds/station/pocket";
import { GARDEN_DEFS, ITEM, PLACE } from "../../src/worlds/garden/pocket";

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe("garden finds in the pocket", () => {
  it("never reuses an id from the chain or the station and gives every piece a model", () => {
    const taken = new Set([...chain.items!, ...chain.unlocks!, ...STATION_DEFS.items!, ...STATION_DEFS.unlocks!].map((d) => d.id));
    for (const d of [...GARDEN_DEFS.items!, ...GARDEN_DEFS.unlocks!]) {
      expect(taken.has(d.id), d.id).toBe(false);
      expect(d.id.startsWith("garden-"), d.id).toBe(true);
      expect(d.model, d.id).toBeTruthy();
    }
  });

  it("spends a held seed on the soil and on nothing else", () => {
    vi.useFakeTimers();
    const p = createPocket(memory());
    p.register(chain);
    p.register(GARDEN_DEFS);
    p.enter("station");
    const used: string[] = [];
    p.onUse(ITEM.seed, () => void used.push("soil"));
    p.give(ITEM.seed);
    p.hold(ITEM.seed);
    p.use(true);
    vi.advanceTimersByTime(500);
    expect(used).toEqual([]);
    p.at(PLACE.soil, true);
    p.use(true);
    vi.advanceTimersByTime(500);
    expect(used).toEqual(["soil"]);
    vi.useRealTimers();
  });
});
