import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { chain, DEEPER, FINDS, PAYOFF, PLACES, TOTAL } from "../../src/pocket/chain";
import { createPocket } from "../../src/pocket/core";

const items = chain.items!;
const unlocks = chain.unlocks!;
const recipes = chain.recipes!;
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
    for (const r of recipes) if (got.has(r.a) && got.has(r.b)) [r.makes, r.unlock].forEach(gain);
    for (const u of uses) if (got.has(u.item) && (!u.with || got.has(u.with))) [u.makes, u.unlock].forEach(gain);
    if (got.has(PAYOFF)) gain(DEEPER);
  }
  return got;
}

function ancestors(id: string, seen = new Set<string>()): Set<string> {
  if (seen.has(id)) return seen;
  seen.add(id);
  for (const r of recipes) if (r.makes === id || r.unlock === id) [r.a, r.b].forEach((x) => ancestors(x, seen));
  for (const u of uses) if (u.makes === id || u.unlock === id) [u.item, u.with].forEach((x) => x && ancestors(x, seen));
  return seen;
}

describe("the secret chain", () => {
  it("has at least fifteen secrets and every reference is defined", () => {
    expect(TOTAL).toBeGreaterThanOrEqual(15);
    expect(known.size).toBe(TOTAL);
    for (const r of recipes) for (const id of [r.a, r.b, r.makes, r.unlock]) if (id) expect(known, id).toContain(id);
    for (const u of uses) for (const id of [u.item, u.makes, u.unlock, u.with]) if (id) expect(known, id).toContain(id);
    for (const f of FINDS) expect(known).toContain(f.item);
    for (const u of uses) if (u.place) expect(chain.places!.map((p) => p.id)).toContain(u.place);
    for (const r of recipes) expect(!!(r.makes || r.unlock) !== (r.hint !== undefined)).toBe(true);
  });

  it("never has two recipes for one pair", () => {
    const pairs = recipes.map((r) => [r.a, r.b].sort().join("+"));
    expect(new Set(pairs).size).toBe(pairs.length);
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

  it("only hands out items from finds, recipes and uses", () => {
    const made = new Set([...recipes.map((r) => r.makes), ...uses.map((u) => u.makes), ...FINDS.map((f) => f.item)]);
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
    expect(p.combine("moon-dust", "ice")).toEqual({ kind: "made", made: ["comet"] });
    expect(p.combine("feather", "hammer").kind).toBe("made");
    expect(p.combine("chart-left", "chart-right").kind).toBe("made");
    holdIn("drop-kit", "moon");
    expect(p.has("proof")).toBe(true);
    holdIn("comet", "projects");
    expect(p.has("comet-tail")).toBe(true);
    holdIn("watch", "vault", PLACES.versionDoor);
    expect(p.has("running-watch")).toBe(true);
    expect(p.combine("comet-tail", "proof").kind).toBe("made");
    expect(p.combine("bent-light", "running-watch").kind).toBe("made");
    holdIn("spacetime", "projects", PLACES.missingStar);
    expect(p.found(PAYOFF)).toBe(true);
    expect(p.items().sort()).toEqual(["chart", "lint"]);

    p.give("feather");
    expect(p.combine("lint", "feather").kind).toBe("made");
    holdIn("duster", "projects");
    expect(p.found("polished-sky")).toBe(true);
    p.unlock(DEEPER);
    expect(p.count()).toBe(TOTAL);
  });
});
