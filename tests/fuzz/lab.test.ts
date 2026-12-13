import { describe, expect, it, vi } from "vitest";
import { SEEDS, describeFailure, fuzz, seedList, type PlaceSpec } from "./kit/driver";
import { routeProbe } from "./kit/route";
import { grantAll } from "./places/moon";
import { insideRoute } from "./places/route-bounds";
import { createLab } from "../../src/worlds/lab/scene";

vi.mock("three", async () => (await import("./kit/three")).mocked());

const spec: PlaceSpec = {
  id: "lab",
  open: (seed) => {
    if (seed % 2 === 0) grantAll();
    return routeProbe("lab", (o) => createLab(o as never));
  },
  inside: insideRoute,
  frames: 600,
};

describe("lab fuzz", () => {
  it("holds every invariant under random input", () => {
    const { failures, tolerated } = fuzz(spec, seedList(391, SEEDS || 1));
    console.log("lab fuzz tolerated", JSON.stringify(tolerated));
    expect(failures.map((f) => describeFailure(spec, f))).toEqual([]);
  });
});
