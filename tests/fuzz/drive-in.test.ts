import { describe, expect, it, vi } from "vitest";
import { SEEDS, describeFailure, fuzz, seedList, type PlaceSpec } from "./kit/driver";
import { routeProbe } from "./kit/route";
import { grantAll } from "./places/moon";
import { insideRoute } from "./places/route-bounds";
import { createDriveIn } from "../../src/worlds/drive-in/world";

vi.mock("three", async () => (await import("./kit/three")).mocked());

const spec: PlaceSpec = {
  id: "drive-in",
  open: (seed) => {
    if (seed % 2 === 0) grantAll();
    return routeProbe("drive-in", (o) => createDriveIn(o as never));
  },
  inside: insideRoute,
  frames: 400,
};

describe("drive-in fuzz", () => {
  it("holds every invariant under random input", () => {
    const { failures, tolerated } = fuzz(spec, seedList(8131, SEEDS || 1));
    console.log("drive-in fuzz tolerated", JSON.stringify(tolerated));
    expect(failures.map((f) => describeFailure(spec, f))).toEqual([]);
  });
});
