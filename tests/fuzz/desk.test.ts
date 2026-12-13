import { describe, expect, it, vi } from "vitest";
import { SEEDS, describeFailure, fuzz, seedList, type PlaceSpec } from "./kit/driver";
import { routeProbe } from "./kit/route";
import { grantAll } from "./places/moon";
import { insideRoute } from "./places/route-bounds";
import { createDesk } from "../../src/worlds/desk/world";

vi.mock("three", async () => (await import("./kit/three")).mocked());

const spec: PlaceSpec = {
  id: "desk",
  open: (seed) => {
    if (seed % 2 === 0) grantAll();
    return routeProbe("desk", (o) => createDesk(o as never));
  },
  inside: insideRoute,
  frames: 600,
};

describe("desk fuzz", () => {
  it("holds every invariant under random input", () => {
    const { failures, tolerated } = fuzz(spec, seedList(4101, SEEDS || 1));
    console.log("desk fuzz tolerated", JSON.stringify(tolerated));
    expect(failures.map((f) => describeFailure(spec, f))).toEqual([]);
  });
});
