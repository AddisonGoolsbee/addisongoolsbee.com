import { describe, expect, it } from "vitest";
import { buildStation } from "../../src/worlds/station/world";
import { SEEDS, describeFailure, fuzz, seedList, type PlaceSpec } from "./kit/driver";
import { headlessRealm, realmProbe } from "./kit/realm";
import { grantAll } from "./places/moon";
import { insideRealm } from "./places/realm-bounds";

const spec: PlaceSpec = {
  id: "station",
  open: (seed) => {
    if (seed % 2 === 0) grantAll();
    return realmProbe(headlessRealm({ builds: { station: buildStation }, first: "station" }));
  },
  inside: insideRealm,
  frames: 600,
};

describe("station fuzz", () => {
  it("holds every invariant under random input", () => {
    const { failures, tolerated } = fuzz(spec, seedList(701, SEEDS || 1));
    console.log("station fuzz tolerated", JSON.stringify(tolerated));
    expect(failures.map((f) => describeFailure(spec, f))).toEqual([]);
  });
});
