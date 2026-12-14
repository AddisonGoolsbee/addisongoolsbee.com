import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { chain, DEEPER, FINDS, PAYOFF, PLACES, TOTAL } from "../../src/pocket/chain";
import { createPocket } from "../../src/pocket/core";

const items = chain.items!;
const unlocks = chain.unlocks!;
const uses = chain.uses!;
const known = new Set([...items, ...unlocks].map((d) => d.id));

function reachable() {
  const got = new Set(FINDS.map((f) => f.item));
  for (let grew = true; grew; ) {
    grew = false;
    const gain = (id?: string) => {
      if (id && !got.has(id)) {
        got.add(id);
        grew = true;
      }
    };
    for (const u of uses) if (got.has(u.item) && (!u.with || got.has(u.with))) [u.makes, u.unlock].forEach(gain);
    if (got.has(PAYOFF)) gain(DEEPER);
  }
  return got;
}

function ancestors(id: string, seen = new Set<string>()): Set<string> {
  if (seen.has(id)) return seen;
  seen.add(id);
  for (const u of uses) if (u.makes === id || u.unlock === id) [u.item, u.with].forEach((x) => x && ancestors(x, seen));
  return seen;
}

describe("the secret chain", () => {
  it("has at least fifteen secrets and every reference is defined", () => {
    expect(TOTAL).toBeGreaterThanOrEqual(15);
    expect(known.size).toBe(TOTAL);
    for (const u of uses) for (const id of [u.item, u.makes, u.unlock, u.with]) if (id) expect(known, id).toContain(id);
    for (const f of FINDS) expect(known).toContain(f.item);
    for (const u of uses) if (u.place) expect(chain.places!.map((p) => p.id)).toContain(u.place);
    for (const u of uses) expect(!!(u.makes || u.unlock || u.hint !== undefined), u.item).toBe(true);
  });

  it("never has two rules for one held item in the same spot", () => {
    const keys = uses.map((u) => [u.item, u.world, u.place, u.with].join("|"));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("can reach every secret from an empty pocket", () => {
    const got = reachable();
    for (const id of known) expect(got, id).toContain(id);
  });

  it("makes the payoff need finds from five different worlds", () => {
    const needed = ancestors(PAYOFF);
    const worlds = new Set(FINDS.filter((f) => needed.has(f.item)).map((f) => f.world));
    expect(worlds.size).toBeGreaterThanOrEqual(5);
  });

  it("only hands out items from finds and uses", () => {
    const made = new Set([...uses.map((u) => u.makes), ...FINDS.map((f) => f.item)]);
    for (const d of items) expect(made, d.id).toContain(d.id);
  });
});

describe("a full playthrough on the real pocket", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("walks from the first find to the payoff", () => {
    const data = new Map<string, string>();
    const p = createPocket({ getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) });
    p.register(chain);
    const holdIn = (id: string, world: string, place?: string) => {
      p.enter(world);
      if (place) p.at(place, true);
      p.hold(id);
      expect(p.use(!!place)).toBe(true);
      vi.runAllTimers();
      if (place) p.at(place, false);
    };

    p.give("lint");
    p.enter("arcade");
    p.give("token");
    p.enter("moon");
    p.give("moon-dust");
    p.enter("vault");
    p.give("hammer");
    p.give("chart-left");
    p.enter("lab");
    p.give("feather");
    p.enter("station");
    p.give("watch");
    p.give("chart-right");

    holdIn("token", "station", PLACES.vending);
    expect(p.has("ice")).toBe(true);
    holdIn("chart-right", "station");
    expect(p.has("chart")).toBe(true);
    holdIn("ice", "moon");
    expect(p.has("comet")).toBe(true);
    holdIn("hammer", "lab");
    expect(p.has("drop-kit")).toBe(true);
    holdIn("drop-kit", "moon");
    expect(p.has("proof")).toBe(true);
    holdIn("comet", "projects");
    expect(p.has("comet-tail")).toBe(true);
    holdIn("watch", "vault", PLACES.versionDoor);
    expect(p.has("running-watch")).toBe(true);
    holdIn("proof", "projects");
    holdIn("running-watch", "vault", PLACES.versionDoor);
    expect(p.has("spacetime")).toBe(true);
    holdIn("spacetime", "projects", PLACES.missingStar);
    expect(p.found(PAYOFF)).toBe(true);
    expect(p.items().sort()).toEqual(["chart", "lint"]);

    p.give("feather");
    holdIn("feather", "projects");
    holdIn("duster", "projects");
    expect(p.found("polished-sky")).toBe(true);
    p.unlock(DEEPER);
    expect(p.count()).toBe(TOTAL);
  });
});
