import { describe, expect, it } from "vitest";
import { tracks } from "../../src/worlds/arcade/games/tiltglobe/tracks";
import { suite } from "./tiltglobe-runs";

describe(`tiltglobe bots on ${tracks()[2].name}`, () => {
  it("random never gets there in time, competent finishes every run through every gate, near perfect is fast", () => {
    const r = suite(2);
    expect(r.random.finished).toBe(0);
    expect(r.competent.finished).toBe(r.competent.runs);
    expect(r.competent.ordered).toBe(r.competent.runs);
    expect(r.perfect.finished).toBe(r.perfect.runs);
    expect(r.perfect.ordered).toBe(r.perfect.runs);
    expect(r.perfect.time.max).toBeLessThan(r.competent.time.min * 0.85);
  });
});
