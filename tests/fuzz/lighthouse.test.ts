import { describe, expect, it, vi } from "vitest";
import { SEEDS, describeFailure, fuzz, seedList, type PlaceSpec } from "./kit/driver";
import { routeProbe } from "./kit/route";
import { grantAll } from "./places/moon";
import { insideRoute } from "./places/route-bounds";
import { createLighthouse } from "../../src/worlds/lighthouse/world";

vi.mock("three", async () => (await import("./kit/three")).mocked());

const spec: PlaceSpec = {
  id: "lighthouse",
  open: (seed) => {
    if (seed % 2 === 0) grantAll();
    return routeProbe("lighthouse", (o) => createLighthouse(o as never));
  },
  inside: insideRoute,
  frames: 400,
};

describe("lighthouse fuzz", () => {
  it("holds every invariant under random input", () => {
    const { failures, tolerated } = fuzz(spec, seedList(10161, SEEDS || 1));
    console.log("lighthouse fuzz tolerated", JSON.stringify(tolerated));
    expect(failures.map((f) => describeFailure(spec, f))).toEqual([]);
  });
});
