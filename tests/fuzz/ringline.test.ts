import { describe, expect, it, vi } from "vitest";
import { SEEDS, describeFailure, fuzz, seedList, type PlaceSpec } from "./kit/driver";
import { routeProbe } from "./kit/route";
import { grantAll } from "./places/moon";
import { insideRoute } from "./places/route-bounds";
import { createRingline } from "../../src/worlds/ringline/world";

vi.mock("three", async () => (await import("./kit/three")).mocked());

const spec: PlaceSpec = {
  id: "ringline",
  open: (seed) => {
    if (seed % 2 === 0) grantAll();
    return routeProbe("ringline", (o) => createRingline(o as never));
  },
  inside: insideRoute,
  frames: 400,
};

describe("ringline fuzz", () => {
  it("holds every invariant under random input", () => {
    const { failures, tolerated } = fuzz(spec, seedList(8141, SEEDS || 1));
    console.log("ringline fuzz tolerated", JSON.stringify(tolerated));
    expect(failures.map((f) => describeFailure(spec, f))).toEqual([]);
  });
});
