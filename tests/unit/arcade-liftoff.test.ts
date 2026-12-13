import { describe, expect, it } from "vitest";
import { COUNT, GOAL, GRACE, Liftoff, rivalRate } from "../../src/worlds/arcade/games/liftoff/rules";

const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

function toRace(l: Liftoff) {
  for (let i = 0; i < 1000 && l.phase !== "race"; i++) l.advance(1 / 60);
}

function race(l: Liftoff, rate: number, alternate = true) {
  let side = 0;
  let t = 0;
  let next = 0;
  while (l.phase === "race" && t < 60) {
    l.advance(1 / 240);
    t += 1 / 240;
    if (t >= next) {
      l.press(side);
      if (alternate) side = 1 - side;
      next += 1 / rate;
    }
  }
}

describe("liftoff", () => {
  it("counts down before the race and rival rockets get quicker each heat", () => {
    const l = new Liftoff(seeded(1));
    l.press(0);
    expect(l.phase).toBe("count");
    l.advance(COUNT - 0.01);
    expect(l.phase).toBe("count");
    l.advance(0.02);
    expect(l.phase).toBe("race");
    expect(rivalRate(5)).toBeGreaterThan(rivalRate(1));
  });

  it("alternating fast wins the heat and starts the next", () => {
    const l = new Liftoff(seeded(2));
    l.press(0);
    toRace(l);
    race(l, 9);
    expect(l.phase).toBe("won");
    expect(l.me.alt).toBeGreaterThanOrEqual(GOAL);
    expect(l.rival.alt).toBeLessThan(GOAL);
    expect(l.pumps / l.raced).toBeGreaterThan(8);
    expect(l.pumps / l.raced).toBeLessThan(9.5);
    toRace(l);
    expect(l.heat).toBe(2);
    expect(l.me.alt).toBe(0);
  });

  it("hammering one button sputters and loses", () => {
    const l = new Liftoff(seeded(3));
    l.press(0);
    toRace(l);
    race(l, 12, false);
    expect(l.phase).toBe("lost");
    expect(l.cause).toBe("beaten");
    expect(l.me.alt).toBeLessThan(2);
  });

  it("jumping the gun during the count loses, after a short grace", () => {
    const l = new Liftoff(seeded(4));
    l.press(0);
    l.advance(GRACE / 2);
    l.press(1);
    expect(l.phase).toBe("count");
    l.advance(GRACE);
    l.press(1);
    expect(l.phase).toBe("lost");
    expect(l.cause).toBe("early");
  });
});
