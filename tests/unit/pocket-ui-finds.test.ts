import { describe, expect, it } from "vitest";
import { chain } from "../../src/pocket/chain";
import { createPocket } from "../../src/pocket/core";

describe("what the pocket panel can do to your finds", () => {
  it("never writes a shorter find list, whatever is tapped, held, used or carried between worlds", () => {
    const data = new Map<string, string>();
    let longest = 0;
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => {
        const found = (JSON.parse(v) as { found: string[] }).found.length;
        expect(found).toBeGreaterThanOrEqual(longest);
        longest = found;
        data.set(k, v);
      },
    };
    const p = createPocket(storage);
    p.register(chain);
    const ids = chain.items!.map((i) => i.id);
    let seed = 7;
    const pick = <T,>(xs: T[]) => xs[(seed = (seed * 1103515245 + 12345) & 0x7fffffff) % xs.length];
    for (let step = 0; step < 4000; step++) {
      const owned = p.items();
      const action = pick(["give", "hold", "drop", "enter", "use"] as const);
      if (action === "give") p.give(pick(ids));
      else if (action === "hold" && owned.length) p.hold(pick(owned));
      else if (action === "drop") p.hold(null);
      else if (action === "enter") p.enter(pick(["moon", "lab", "station", "projects", "vault"]));
      else if (action === "use") p.use();
    }
    expect(longest).toBeGreaterThan(5);
  });
});
