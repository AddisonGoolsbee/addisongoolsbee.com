import { describe, expect, it } from "vitest";
import { buildVault } from "../../src/worlds/vault/engine";
import { SEEDS, describeFailure, fuzz, seedList, type PlaceSpec } from "./kit/driver";
import { headlessRealm, realmProbe } from "./kit/realm";
import { grantAll } from "./places/moon";
import { insideRealm } from "./places/realm-bounds";

const spec: PlaceSpec = {
  id: "vault",
  open: (seed) => {
    if (seed % 2 === 0) grantAll();
    return realmProbe(headlessRealm({ builds: { vault: buildVault }, first: "vault" }));
  },
  inside: insideRealm,
  frames: 600,
};

describe("vault fuzz", () => {
  it("holds every invariant under random input", () => {
    const { failures, tolerated } = fuzz(spec, seedList(501, SEEDS || 1));
    console.log("vault fuzz tolerated", JSON.stringify(tolerated));
    expect(failures.map((f) => describeFailure(spec, f))).toEqual([]);
  });
});
