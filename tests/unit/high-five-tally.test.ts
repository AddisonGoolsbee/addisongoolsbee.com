import { describe, expect, it } from "vitest";
import { createTally } from "../../src/components/highFiveTally";

describe("global high five tally", () => {
  it("adds a press the moment it happens and settles on the server's answer", () => {
    const t = createTally();
    expect(t.shown()).toBe("loading");
    t.read(1234);
    const a = t.press();
    expect(t.shown()).toBe(1235);
    a.answer(1235);
    expect(t.shown()).toBe(1235);
  });

  it("never goes backwards when fast presses are answered out of order", () => {
    const t = createTally();
    t.read(100);
    const hits = [t.press(), t.press(), t.press()];
    expect(t.shown()).toBe(103);
    const seen: number[] = [];
    hits[2].answer(103);
    seen.push(t.shown() as number);
    hits[0].answer(101);
    seen.push(t.shown() as number);
    hits[1].answer(102);
    seen.push(t.shown() as number);
    expect(seen).toEqual([103, 103, 103]);
  });

  it("takes in everyone else's high fives from the answer", () => {
    const t = createTally();
    t.read(100);
    const a = t.press();
    t.press();
    a.answer(150);
    expect(t.shown()).toBe(151);
  });

  it("takes back only a press the server refused", () => {
    const t = createTally();
    t.read(1234);
    const a = t.press();
    expect(t.shown()).toBe(1235);
    a.refused();
    expect(t.shown()).toBe(1234);
  });

  it("keeps the higher of a late first read and a press answer", () => {
    const t = createTally();
    const a = t.press();
    expect(t.shown()).toBe("loading");
    a.answer(1235);
    expect(t.shown()).toBe(1235);
    t.read(1234);
    expect(t.shown()).toBe(1235);
  });

  it("shows nothing when the first read fails until a press gets an answer", () => {
    const t = createTally();
    t.readFailed();
    expect(t.shown()).toBe("failed");
    t.press().answer(1235);
    expect(t.shown()).toBe(1235);
  });
});
