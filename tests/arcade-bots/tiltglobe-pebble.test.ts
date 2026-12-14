import { describe, expect, it } from "vitest";
import { tracks } from "../../src/worlds/arcade/games/tiltglobe/tracks";
import { suite } from "./tiltglobe-runs";

describe(`tiltglobe bots on ${tracks()[0].name}`, () => {
  it("the first track is easy enough that random tilting gets there in time at most once in four, competent finishes every run through every gate, near perfect is fast", () => {
    const r = suite(0);
    expect(r.random.finished).toBeLessThanOrEqual(1);
    expect(r.competent.finished).toBe(r.competent.runs);
    expect(r.competent.ordered).toBe(r.competent.runs);
    expect(r.perfect.finished).toBe(r.perfect.runs);
    expect(r.perfect.ordered).toBe(r.perfect.runs);
    expect(r.perfect.time.max).toBeLessThan(r.competent.time.min * 0.9);
  });
});
