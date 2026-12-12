import { describe, expect, it } from "vitest";
import { Echo, extend, patienceFor, START_LENGTH, stepFor } from "../../src/worlds/arcade/games/echo/rules";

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

  it("a wrong bell or a slow answer ends the run with the last full echo", () => {
    const wrong = new Echo(seeded(6));
    wrong.press(0);
    untilInput(wrong);
    for (const side of wrong.seq) wrong.press(side);
    untilInput(wrong);
    wrong.press(1 - wrong.seq[0]);
    expect(wrong.phase).toBe("over");
    expect(wrong.cause).toBe("wrong");
    expect(wrong.score).toBe(START_LENGTH);

    const slow = new Echo(seeded(7));
    slow.press(1);
    untilInput(slow);
    slow.advance(5);
    expect(slow.cause).toBe("late");
    expect(slow.score).toBe(0);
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
