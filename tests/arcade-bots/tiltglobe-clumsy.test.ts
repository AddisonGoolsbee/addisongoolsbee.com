import { describe, expect, it } from "vitest";
import { tracks } from "../../src/worlds/arcade/games/tiltglobe/tracks";
import { clumsyRun } from "./tiltglobe-clumsy";

describe("tiltglobe for a clumsy first timer", () => {
  for (const [index, need] of [
    [0, 8],
    [1, 5],
  ] as const)
    it(`${tracks()[index].name}: late, overshooting, sometimes full tilt on digital keys, still reaches the cup in at least ${need} of 10`, () => {
      const runs = Array.from({ length: 10 }, (_, k) => clumsyRun(index, 11 + k * 101, 240));
      const done = runs.filter((r) => r.finished);
      console.log(`${tracks()[index].name} clumsy: ${done.length}/10 reached the cup, times ${done.map((r) => r.time.toFixed(0)).join(" ")} s, falls ${runs.map((r) => r.falls).join(" ")}`);
      expect(done.length).toBeGreaterThanOrEqual(need);
    });
});
