import { describe, expect, it } from "vitest";
import { halfFor, LIVES, motionFor, Needle, pointsFor, speedFor } from "../../src/worlds/arcade/games/needle/rules";

const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

function swingTo(n: Needle, target: number) {
  for (let i = 0; i < 200000; i++) {
    if (Math.abs(n.angle - target) < 0.004) return;
    n.advance(1 / 2000);
  }
  throw new Error("needle never reached the target");
}

describe("needle", () => {
  it("narrows the gap and speeds up with every level", () => {
    expect(halfFor(10)).toBeLessThan(halfFor(1));
    expect(halfFor(100)).toBe(0.055);
    expect(speedFor(10)).toBeGreaterThan(speedFor(1));
    expect(motionFor(1)).toBe("steady");
    expect(motionFor(5)).toBe("swing");
    expect(motionFor(9)).toBe("stutter");
  });

  it("scores more for the centre and multiplies by the streak", () => {
    expect(pointsFor(0, 0.2, 0)).toEqual({ points: 150, perfect: true });
    expect(pointsFor(0.15, 0.2, 0)).toEqual({ points: 25, perfect: false });
    expect(pointsFor(0, 0.2, 5).points).toBe(225);
  });

  it("stopping inside the gap scores and moves the gap away", () => {
    const n = new Needle(seeded(4));
    n.stop();
    expect(n.phase).toBe("swing");
    const center = n.center;
    swingTo(n, center);
    n.stop();
    expect(n.phase).toBe("stopped");
    expect(n.score).toBeGreaterThan(100);
    expect(n.level).toBe(2);
    expect(Math.abs(n.center - n.angle)).toBeGreaterThanOrEqual(0.5);
    n.advance(1);
    expect(n.phase).toBe("swing");
  });

  it("three misses end the run", () => {
    const n = new Needle(seeded(9));
    n.stop();
    for (let i = 0; i < LIVES; i++) {
      swingTo(n, n.center > 0 ? -0.9 : 0.9);
      n.stop();
      n.advance(1);
    }
    expect(n.phase).toBe("over");
    expect(n.lives).toBe(0);
    expect(n.take().at(-1)).toEqual({ kind: "over", score: 0 });
  });

  it("the needle stays on the dial in every kind of motion", () => {
    for (const level of [1, 5, 9]) {
      const n = new Needle(seeded(level));
      n.level = level;
      n.stop();
      for (let i = 0; i < 5000; i++) {
        n.advance(1 / 120);
        expect(Math.abs(n.angle)).toBeLessThanOrEqual(1);
      }
    }
  });
});
