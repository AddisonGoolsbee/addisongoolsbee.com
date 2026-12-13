import { expect, it } from "vitest";
import { SEEDS, describeFailure, fuzz, seedList, type Known, type PlaceSpec } from "./driver";

export function fuzzes(spec: PlaceSpec, base: number, known: Known[] = []) {
  it(`${spec.id} holds every invariant under random input`, () => {
    const { failures, tolerated } = fuzz(spec, seedList(base, SEEDS || 1), known);
    if (tolerated.length) console.log(spec.id, "fuzz tolerated", JSON.stringify(tolerated));
    expect(failures.map((f) => describeFailure(spec, f))).toEqual([]);
  });
}
