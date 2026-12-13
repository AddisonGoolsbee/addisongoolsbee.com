import { describe, expect, it } from "vitest";
import { bellsFor, Echo, extend, FOURTH_BELL, LIVES, patienceFor, START_LENGTH, stepFor, THIRD_BELL } from "../../src/worlds/arcade/games/echo/rules";

const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

function untilInput(e: Echo) {
  for (let i = 0; i < 10000 && e.phase !== "input"; i++) e.advance(1 / 60);
}

describe("echo", () => {
  it("plays faster and waits less as the sequence grows", () => {
    expect(stepFor(12)).toBeLessThan(stepFor(START_LENGTH));
    expect(stepFor(100)).toBe(0.2);
    expect(patienceFor(100)).toBe(0.85);
  });

  it("rarely repeats a bell three times running", () => {
    const rnd = seeded(3);
    let seq: number[] = [];
    for (let i = 0; i < 3000; i++) seq = extend(seq, rnd);
    let triples = 0;
    for (let i = 2; i < seq.length; i++) if (seq[i] === seq[i - 1] && seq[i] === seq[i - 2]) triples++;
    expect(triples / seq.length).toBeLessThan(0.08);
  });

  it("shows the sequence, takes the echo and grows by one", () => {
    const e = new Echo(seeded(5));
    e.press(0);
    expect(e.seq).toHaveLength(START_LENGTH);
    untilInput(e);
    expect(e.take().filter((x) => x.kind === "show")).toHaveLength(START_LENGTH);
    for (const side of e.seq) e.press(side);
    expect(e.phase).toBe("good");
    expect(e.score).toBe(START_LENGTH);
    untilInput(e);
    expect(e.seq).toHaveLength(START_LENGTH + 1);
  });

  it("a wrong bell or a slow answer costs a heart and sings the same phrase again; the third ends it", () => {
    const e = new Echo(seeded(6));
    e.press(0);
    untilInput(e);
    for (const side of e.seq) e.press(side);
    untilInput(e);
    const phrase = [...e.seq];
    e.press(1 - e.seq[0]);
    expect(e.phase).toBe("show");
    expect(e.lives).toBe(LIVES - 1);
    expect(e.seq).toEqual(phrase);
    untilInput(e);
    e.advance(5);
    expect(e.lives).toBe(LIVES - 2);
    untilInput(e);
    e.press(1 - e.seq[0]);
    expect(e.phase).toBe("over");
    expect(e.score).toBe(START_LENGTH);
  });

  it("adds a third bell and then a fourth as the phrase grows", () => {
    expect(bellsFor(START_LENGTH)).toBe(2);
    expect(bellsFor(THIRD_BELL)).toBe(3);
    expect(bellsFor(FOURTH_BELL)).toBe(4);
    const e = new Echo(seeded(9));
    e.press(0);
    const kinds: string[] = [];
    while (e.seq.length < FOURTH_BELL + 2) {
      untilInput(e);
      for (const side of e.seq) e.press(side);
      kinds.push(...e.take().map((x) => x.kind));
    }
    expect(kinds.filter((k) => k === "bell")).toHaveLength(2);
    expect(new Set(e.seq).size).toBe(4);
  });

  it("ignores presses while it sings", () => {
    const e = new Echo(seeded(8));
    e.press(0);
    e.advance(0.8);
    e.press(0);
    e.press(1);
    expect(e.phase).toBe("show");
  });
});
