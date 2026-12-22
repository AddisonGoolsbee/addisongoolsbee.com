// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { SEEDS, describeFailure, fuzz, seedList } from "./kit/driver";
import { moon } from "./places/moon";

describe("moon fuzz", () => {
  it("holds every invariant under random input", () => {
    const t = performance.now();
    const { failures, tolerated } = fuzz(moon, seedList(101, SEEDS || 1));
    console.log("moon fuzz", (performance.now() - t).toFixed(0), "ms", tolerated);
    expect(failures.map((f) => describeFailure(moon, f))).toEqual([]);
  });
});
