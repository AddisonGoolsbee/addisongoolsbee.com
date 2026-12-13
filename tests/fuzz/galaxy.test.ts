import { describe, expect, it } from "vitest";
import { buildGalaxy } from "../../src/worlds/galaxy/game";
import { SEEDS, describeFailure, fuzz, seedList, type PlaceSpec } from "./kit/driver";
import { headlessRealm, realmProbe } from "./kit/realm";
import { grantAll } from "./places/moon";
import { insideRealm } from "./places/realm-bounds";

const spec: PlaceSpec = {
  id: "galaxy",
  open: (seed) => {
    if (seed % 2 === 0) grantAll();
    return realmProbe(headlessRealm({ builds: { galaxy: buildGalaxy }, first: "galaxy" }));
  },
  inside: insideRealm,
  limits: { rise: 8, fall: 12 },
  frames: 600,
};

describe("galaxy fuzz", () => {
  it("holds every invariant under random input", () => {
    const { failures, tolerated } = fuzz(spec, seedList(601, SEEDS || 1));
    console.log("galaxy fuzz tolerated", JSON.stringify(tolerated));
    expect(failures.map((f) => describeFailure(spec, f))).toEqual([]);
  });
});
