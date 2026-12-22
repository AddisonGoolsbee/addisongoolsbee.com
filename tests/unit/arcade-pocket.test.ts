// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { chain } from "../../src/pocket/chain";
import { createPocket } from "../../src/pocket/core";
import { ARCADE_DEFS, ITEM, PLACE, UNLOCK } from "../../src/worlds/arcade/pocket";
import { STATION_DEFS } from "../../src/worlds/station/pocket";

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

function fresh() {
  const p = createPocket(memory());
  p.register(chain);
  p.register(ARCADE_DEFS);
  p.enter("arcade");
  return p;
}

describe("arcade secrets in the pocket", () => {
  it("never reuses another world's id and gives every piece a model", () => {
    const taken = new Set([...chain.items!, ...chain.unlocks!, ...STATION_DEFS.items!, ...STATION_DEFS.unlocks!].map((d) => d.id));
    for (const d of [...ARCADE_DEFS.items!, ...ARCADE_DEFS.unlocks!]) {
      expect(taken.has(d.id), d.id).toBe(false);
      expect(d.model, d.id).toBeTruthy();
    }
  });

  it("spends a held slug at the claw machine and finds One More Go once", () => {
    vi.useFakeTimers();
    const p = fresh();
    p.give(ITEM.slug);
    p.hold(ITEM.slug);
    p.at(PLACE.claw, true);
    p.use(true);
    vi.advanceTimersByTime(1000);
    expect(p.has(ITEM.slug)).toBe(false);
    expect(p.found(UNLOCK.credit)).toBe(true);
    vi.useRealTimers();
  });

  it("keeps the holey token at the claw machine", () => {
    vi.useFakeTimers();
    const p = fresh();
    p.give("token");
    p.hold("token");
    p.at(PLACE.claw, true);
    p.use(true);
    vi.advanceTimersByTime(1000);
    expect(p.has("token")).toBe(true);
    vi.useRealTimers();
  });

  it("cracks the capsule with the hammer, builds the bootleg and plays it to a kill screen", () => {
    vi.useFakeTimers();
    const p = fresh();
    p.give(ITEM.capsule);
    p.give(ITEM.cartridge);
    p.hold(ITEM.capsule);
    expect(p.use()).toBe(false);
    p.give("hammer");
    p.hold("hammer");
    p.use();
    vi.advanceTimersByTime(1500);
    expect(p.has(ITEM.chip)).toBe(true);
    expect(p.has("hammer")).toBe(true);
    expect(p.has(ITEM.capsule)).toBe(false);
    p.hold(ITEM.chip);
    p.use();
    vi.advanceTimersByTime(1500);
    expect(p.has(ITEM.bootleg)).toBe(true);
    p.hold(ITEM.bootleg);
    p.at(PLACE.cabinet, true);
    p.use(true);
    vi.advanceTimersByTime(1500);
    expect(p.found(UNLOCK.killScreen)).toBe(true);
    expect(p.has(ITEM.bootleg)).toBe(true);
    vi.useRealTimers();
  });

  it("only counts the claw machine and the cabinets inside the arcade", () => {
    vi.useFakeTimers();
    const p = fresh();
    p.enter("station");
    p.give(ITEM.slug);
    p.hold(ITEM.slug);
    p.at(PLACE.claw, true);
    p.use(true);
    vi.advanceTimersByTime(1000);
    expect(p.has(ITEM.slug)).toBe(true);
    vi.useRealTimers();
  });
});
