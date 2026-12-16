// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { chain } from "../../src/pocket/chain";
import { createPocket } from "../../src/pocket/core";
import { ITEM, PLACE, STATION_DEFS, UNLOCK } from "../../src/worlds/station/pocket";
import { VENDING_PLACE } from "../../src/worlds/station/crew";

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

function fresh() {
  const p = createPocket(memory());
  p.register(chain);
  p.register(STATION_DEFS);
  p.enter("station");
  return p;
}

describe("station secrets in the pocket", () => {
  it("never reuses a chain id and gives every piece a model", () => {
    const chainIds = new Set([...chain.items!, ...chain.unlocks!].map((d) => d.id));
    for (const d of [...STATION_DEFS.items!, ...STATION_DEFS.unlocks!]) {
      expect(chainIds.has(d.id), d.id).toBe(false);
      expect(d.model, d.id).toBeTruthy();
    }
  });

  it("turns a held token into ice at the vending machine", () => {
    vi.useFakeTimers();
    const p = fresh();
    p.give("token");
    p.hold("token");
    p.at(VENDING_PLACE, true);
    p.use(true);
    vi.advanceTimersByTime(1500);
    expect(p.has("ice")).toBe(true);
    expect(p.has("token")).toBe(false);
    vi.useRealTimers();
  });

  it("feeds the lodger, then turns the pearl into a pocket moon while the gold star is carried", () => {
    vi.useFakeTimers();
    const p = fresh();
    p.give(ITEM.ration);
    p.hold(ITEM.ration);
    p.at(PLACE.lodger, true);
    p.use(true);
    vi.advanceTimersByTime(2000);
    expect(p.found(UNLOCK.fed)).toBe(true);
    expect(p.has(ITEM.ration)).toBe(false);
    p.give(ITEM.finder);
    p.hold(ITEM.finder);
    p.at(PLACE.telescope, true);
    p.use(true);
    vi.advanceTimersByTime(2000);
    expect(p.has(ITEM.star)).toBe(true);
    expect(p.has(ITEM.finder)).toBe(true);
    p.give(ITEM.pearl);
    p.hold(ITEM.pearl);
    p.use();
    vi.advanceTimersByTime(2000);
    expect(p.has(ITEM.moon)).toBe(true);
    expect(p.has(ITEM.pearl) || p.has(ITEM.star)).toBe(false);
    vi.useRealTimers();
  });

  it("wakes the robot with a grown glowbulb and spends the bulb", () => {
    vi.useFakeTimers();
    const p = fresh();
    p.give(ITEM.glowbulb);
    p.hold(ITEM.glowbulb);
    p.at(PLACE.robot, true);
    p.use(true);
    vi.advanceTimersByTime(1200);
    expect(p.found(UNLOCK.tinker)).toBe(true);
    expect(p.has(ITEM.glowbulb)).toBe(false);
    vi.useRealTimers();
  });
});
