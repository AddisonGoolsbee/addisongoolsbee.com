import { describe, expect, it } from "vitest";
import { drain, FULL, GAIN, Hew, LIVES, nextBranch, START, STUN, type Side } from "../../src/worlds/arcade/games/hew/rules";

const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

const safe = (h: Hew): Side => (h.blocks[0] !== -1 && h.blocks[1] !== -1 ? -1 : 1);

describe("hew", () => {
  it("never grows two branches in a row, so every tree is survivable", () => {
    const rnd = seeded(7);
    let prev: Side = 0;
    let branches = 0;
    for (let i = 0; i < 20000; i++) {
      const next = nextBranch(prev, rnd);
      if (prev !== 0) expect(next).toBe(0);
      if (next !== 0) branches++;
      prev = next;
    }
    expect(branches).toBeGreaterThan(6000);
  });

  it("starts with a clear trunk at the woodcutter and waits for the first chop", () => {
    const h = new Hew(seeded(1));
    expect(h.blocks[0]).toBe(0);
    h.advance(5);
    expect(h.phase).toBe("ready");
    expect(h.time).toBe(START);
  });

  it("drops the tree one block per chop and refills the timer, capped at full", () => {
    const h = new Hew(seeded(3));
    const above = h.blocks[1];
    h.chop(safe(h));
    expect(h.phase).toBe("playing");
    expect(h.score).toBe(1);
    expect(h.blocks[0]).toBe(above);
    expect(h.time).toBe(START + GAIN);
    for (let i = 0; i < 30; i++) h.chop(safe(h));
    expect(h.time).toBe(FULL);
    expect(h.score).toBe(31);
    const events = h.take();
    expect(events.filter((e) => e.kind === "chop")).toHaveLength(31);
    expect(events.find((e) => e.kind === "level")).toEqual({ kind: "level", level: 1 });
  });

  it("a branch that falls on you costs a heart, knocks it off and stuns you for a moment", () => {
    const h = new Hew(seeded(5));
    h.blocks = [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    h.chop(1);
    expect(h.phase).toBe("playing");
    expect(h.lives).toBe(LIVES - 1);
    expect(h.blocks[0]).toBe(0);
    expect(h.score).toBe(1);
    expect(h.take().some((e) => e.kind === "hurt")).toBe(true);
    h.chop(1);
    expect(h.score).toBe(1);
    h.advance(STUN + 0.01);
    h.chop(1);
    expect(h.score).toBe(2);
  });

  it("stepping into a branch costs a heart, and the last heart ends the run", () => {
    const h = new Hew(seeded(5));
    for (let i = 0; i < LIVES; i++) {
      h.blocks[0] = -1;
      h.chop(-1);
      h.advance(STUN + 0.01);
    }
    expect(h.phase).toBe("over");
    expect(h.cause).toBe("branch");
    expect(h.score).toBe(0);
    h.chop(1);
    expect(h.score).toBe(0);
  });

  it("drains faster as the score climbs and runs out of time", () => {
    expect(drain(200)).toBeGreaterThan(drain(0));
    expect(drain(10000)).toBe(40);
    const h = new Hew(seeded(9));
    h.chop(safe(h));
    h.advance(10);
    expect(h.phase).toBe("over");
    expect(h.cause).toBe("time");
    expect(h.time).toBe(0);
  });

  it("a perfect player survives a thousand chops at four a second", () => {
    const h = new Hew(seeded(11));
    for (let i = 0; i < 1000 && h.phase !== "over"; i++) {
      h.chop(safe(h));
      h.advance(0.25 * Math.min(1, 20 / drain(h.score)));
    }
    expect(h.cause).not.toBe("branch");
  });
});
