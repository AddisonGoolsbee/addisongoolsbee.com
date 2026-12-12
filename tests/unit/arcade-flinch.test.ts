import { describe, expect, it } from "vitest";
import { ANTICIPATION, Flinch, RESULT, rivalMs } from "../../src/worlds/arcade/games/flinch/rules";

const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

function toSignal(f: Flinch, from: number) {
  let now = from;
  while (f.phase === "standoff") f.advance((now += 10));
  return now;
}

describe("flinch", () => {
  it("rivals draw faster every round, down to a human floor", () => {
    const rnd = () => 0.5;
    const times = [1, 2, 3, 5, 8, 20].map((r) => rivalMs(r, rnd));
    for (let i = 1; i < times.length; i++) expect(times[i]).toBeLessThanOrEqual(times[i - 1]);
    expect(times[0]).toBe(560);
    expect(times.at(-1)).toBe(172);
  });

  it("measures the reaction in ms and wins when it beats the rival", () => {
    const f = new Flinch(seeded(2));
    f.press(0, 0);
    expect(f.phase).toBe("standoff");
    const at = toSignal(f, 0);
    expect(f.phase).toBe("signal");
    f.press(f.signalAt + 231, at + 231);
    expect(f.phase).toBe("won");
    expect(f.ms).toBe(231);
    expect(f.wins).toBe(1);
    f.advance(at + 231 + RESULT * 1000);
    expect(f.phase).toBe("standoff");
    expect(f.round).toBe(2);
  });

  it("a false start loses, and so does pressing too fast to be a reaction", () => {
    const early = new Flinch(seeded(3));
    early.press(0, 0);
    early.advance(500);
    early.press(500, 500);
    expect(early.phase).toBe("lost");
    expect(early.cause).toBe("early");

    const guess = new Flinch(seeded(3));
    guess.press(0, 0);
    toSignal(guess, 0);
    guess.press(guess.signalAt + ANTICIPATION - 1, guess.signalAt + ANTICIPATION);
    expect(guess.cause).toBe("early");
  });

  it("loses when the rival draws first", () => {
    const f = new Flinch(seeded(4));
    f.press(0, 0);
    toSignal(f, 0);
    f.advance(f.signalAt + f.rival);
    expect(f.phase).toBe("lost");
    expect(f.cause).toBe("slow");
    expect(f.ms).toBeNull();
  });

  it("later rounds add decoys before the signal", () => {
    const f = new Flinch(seeded(6));
    let now = 0;
    f.press(0, 0);
    while (f.round < 4) {
      now = toSignal(f, now);
      f.press(f.signalAt + 150, now + 150);
      now += 150 + RESULT * 1000;
      f.advance(now);
    }
    expect(f.decoys.length).toBeGreaterThan(0);
    for (const d of f.decoys) expect(d).toBeGreaterThan(0.5);
  });

  it("shifts its clock across a pause", () => {
    const f = new Flinch(seeded(8));
    f.press(0, 0);
    f.shift(60000);
    f.advance(1500);
    expect(f.phase).toBe("standoff");
  });
});
