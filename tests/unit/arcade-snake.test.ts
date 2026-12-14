import { describe, expect, it } from "vitest";
import { FRESH, LIVES, PER_LEVEL, rocksFor, Snake, STAGE, STUN, stepFor, streakBonus } from "../../src/worlds/arcade/games/snake/rules";

const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

const run = (s: Snake, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 120) s.advance(1 / 120);
};

describe("snake", () => {
  it("waits for a direction, never reverses into its neck and moves one cell per step", () => {
    const s = new Snake(seeded(1));
    run(s, 2);
    expect(s.phase).toBe("ready");
    s.turn(3);
    expect(s.phase).toBe("ready");
    s.turn(0);
    expect(s.phase).toBe("play");
    const [x, y] = s.head;
    run(s, stepFor(0) * 1.01);
    expect(s.head).toEqual([x, y - 1]);
    s.turn(2);
    expect(s.queue).toEqual([]);
  });

  it("costs a heart per crash, stuns, then waits for a new direction; the last heart ends it", () => {
    const s = new Snake(seeded(2));
    s.turn(0);
    run(s, 3);
    expect(s.lives).toBe(LIVES - 1);
    expect(s.phase).toBe("wait");
    const at = s.head;
    run(s, 2);
    expect(s.head).toEqual(at);
    s.turn(0);
    run(s, STUN + 0.5);
    s.turn(0);
    run(s, 0.5);
    expect(s.phase).toBe("over");
    expect(s.take().some((e) => e.kind === "over")).toBe(true);
  });

  it("grows and scores on a gem, more when eaten fast", () => {
    const s = new Snake(seeded(3));
    const len = s.body.length;
    s.turn(1);
    run(s, stepFor(0) * 8.5);
    expect(s.eaten).toBe(1);
    expect(s.score).toBeGreaterThan(10);
    run(s, stepFor(0));
    expect(s.body.length).toBe(len + 1);
    const eat = s.take().find((e) => e.kind === "eat");
    expect(eat).toBeTruthy();
  });

  it("levels up every few gems or every half minute, speeding up and dropping rocks", () => {
    expect(stepFor(5)).toBeLessThan(stepFor(0));
    expect(rocksFor(0)).toBe(0);
    expect(rocksFor(4)).toBeGreaterThan(rocksFor(1));
    const s = new Snake(seeded(4));
    s.turn(1);
    s.eaten = PER_LEVEL;
    run(s, 0.02);
    expect(s.level).toBe(1);
    expect(s.rocks.length).toBe(rocksFor(1));
    const t = new Snake(seeded(5));
    t.turn(0);
    t.time = STAGE * 2;
    run(t, 0.02);
    expect(t.level).toBe(2);
  });

  it("builds a streak for gems eaten while fresh and pays a bonus for it", () => {
    expect(streakBonus(1)).toBe(0);
    expect(streakBonus(3)).toBeGreaterThan(streakBonus(2));
    const s = new Snake(seeded(7));
    s.turn(1);
    const [x, y] = s.head;
    s.fruit = [x + 1, y];
    run(s, stepFor(0) * 1.01);
    s.fruit = [x + 2, y];
    run(s, stepFor(0));
    const eats = s.take().filter((e) => e.kind === "eat");
    expect(eats.map((e) => (e.kind === "eat" ? e.streak : 0))).toEqual([1, 2]);
    s.fruit = [x + 3, y];
    s.age = FRESH + 1;
    run(s, stepFor(0));
    expect(s.streak).toBe(1);
  });

  it("keeps a turn pressed while stunned and sets off on it", () => {
    const s = new Snake(seeded(8));
    s.turn(0);
    while (s.phase !== "stun") s.advance(1 / 120);
    s.turn(1);
    expect(s.phase).toBe("stun");
    run(s, STUN + 0.01);
    expect(s.phase).toBe("play");
    expect(s.dir).toBe(1);
  });

  it("puts out a gold gem that runs out", () => {
    const s = new Snake(seeded(6));
    s.turn(1);
    s.time = 27;
    s.advance(0.01);
    expect(s.gold).not.toBeNull();
    expect(s.goldLeft).toBeGreaterThan(5);
    s.goldLeft = 0.005;
    s.advance(0.01);
    expect(s.gold).toBeNull();
  });
});
