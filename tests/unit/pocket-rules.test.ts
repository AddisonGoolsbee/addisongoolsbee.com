import { describe, expect, it, vi } from "vitest";
import { createPocket } from "../../src/pocket/core";
import { matchUse, pair } from "../../src/pocket/rules";

const store = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};

describe("pocket paired uses", () => {
  const uses = [...pair("dust", "ice", { world: "moon", makes: "comet", delay: 10 }), ...pair("x", "y", { world: "moon", unlock: "z", delay: 10 }, ["x"])];

  it("works from either item, only in its world and only while carrying the other", () => {
    const s = (held: string, world: string, has: string[]) => matchUse(uses, { held, world, places: new Set(), has: (id) => has.includes(id) });
    expect(s("dust", "moon", ["ice"])?.makes).toBe("comet");
    expect(s("ice", "moon", ["dust"])?.makes).toBe("comet");
    expect(s("ice", "vault", ["dust"])).toBeUndefined();
    expect(s("ice", "moon", [])).toBeUndefined();
  });

  it("spends both items unless one is kept", () => {
    vi.useFakeTimers();
    const p = createPocket(store());
    p.register({ uses });
    p.enter("moon");
    p.give("dust");
    p.give("ice");
    p.hold("ice");
    expect(p.use()).toBe(true);
    vi.advanceTimersByTime(20);
    expect(p.items()).toEqual(["comet"]);
    p.give("x");
    p.give("y");
    p.hold("y");
    p.use();
    vi.advanceTimersByTime(20);
    expect(p.items()).toEqual(["comet", "x"]);
    expect(p.found("z")).toBe(true);
    vi.useRealTimers();
  });

  it("counts the carried half as usable", () => {
    const p = createPocket(store());
    p.register({ uses: pair("a", "b", { world: "w", makes: "c" }) });
    expect(p.usable("a") && p.usable("b")).toBe(true);
    expect(p.usable("c")).toBe(false);
  });

  it("matches nothing when nothing is held", () => {
    expect(matchUse([{ item: "a" }], { held: null, world: "w", places: new Set(), has: () => true })).toBeUndefined();
  });
});
