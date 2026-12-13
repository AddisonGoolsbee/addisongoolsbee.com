import { describe, expect, it } from "vitest";
import { SEEDS, describeFailure, fuzz, seedList } from "./kit/driver";
import { FLOAT_AWAY, moon } from "./places/moon";

describe("moon fuzz", () => {
  it("holds every invariant under random input", () => {
    const t = performance.now();
    const { failures, tolerated } = fuzz(moon, seedList(101, SEEDS || 2), FLOAT_AWAY);
    console.log("moon fuzz", (performance.now() - t).toFixed(0), "ms", tolerated);
    expect(failures.map((f) => describeFailure(moon, f))).toEqual([]);
  });
});
