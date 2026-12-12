import { describe, expect, it } from "vitest";
import { Rope } from "../../src/features/collapse/rope";

const make = () => new Rope({ segments: 12, length: 100, threshold: 44, maxSlack: 96, breeze: 0 }, 200);

const run = (rope: Rope, seconds: number, each?: (t: number) => boolean | void) => {
  let fired = 0;
  for (let t = 0; t < seconds; t += 1 / 60) {
    each?.(t);
    if (rope.step(1 / 60)) fired++;
  }
  return fired;
};

describe("pull cord rope", () => {
  it("hangs straight down from its anchor at its rest length", () => {
    const rope = make();
    run(rope, 2);
    const tip = rope.tip();
    expect(tip.x).toBeCloseTo(200, 3);
    expect(tip.y).toBeGreaterThan(99);
    expect(tip.y).toBeLessThan(101);
    for (let i = 0; i < rope.n; i++) {
      expect(Math.hypot(rope.x[i + 1] - rope.x[i], rope.y[i + 1] - rope.y[i])).toBeCloseTo(rope.segment, 0);
    }
  });

  it("sways in a breeze without drifting off its anchor", () => {
    const rope = new Rope({ segments: 12, length: 100, threshold: 44, maxSlack: 96 }, 200);
    let widest = 0;
    run(rope, 6, () => void (widest = Math.max(widest, Math.abs(rope.tip().x - 200))));
    expect(widest).toBeGreaterThan(0.5);
    expect(widest).toBeLessThan(25);
    expect(rope.x[0]).toBe(200);
  });

  it("feeds out under a tug, resists it, and fires once past the threshold", () => {
    const rope = make();
    run(rope, 1);
    rope.grab(rope.n, 200, 100);
    let pulled = 100;
    const fired = run(rope, 1, () => {
      pulled = Math.min(pulled + 4, 260);
      rope.moveHold(200, pulled);
    });
    expect(fired).toBe(1);
    expect(rope.slack).toBeGreaterThan(rope.threshold);
    expect(rope.slack).toBeLessThan(rope.maxSlack);
    expect(rope.tip().y).toBeLessThan(260);
  });

  it("a short tug below the threshold never fires", () => {
    const rope = make();
    run(rope, 1);
    rope.grab(rope.n, 200, 100);
    rope.moveHold(200, 130);
    expect(run(rope, 1)).toBe(0);
    expect(rope.tension).toBeLessThan(1);
  });

  it("snaps back with a bounce above its rest point and settles", () => {
    const rope = new Rope({ segments: 12, length: 100, threshold: 44, maxSlack: 96, breeze: 0.05 }, 200);
    run(rope, 1);
    rope.grab(rope.n, 200, 100);
    rope.moveHold(200, 240);
    run(rope, 0.5);
    rope.release();
    let highest = Infinity;
    run(rope, 0.6, () => void (highest = Math.min(highest, rope.tip().y)));
    expect(highest).toBeLessThan(95);
    run(rope, 4);
    expect(rope.slack).toBeLessThan(0.5);
    expect(Math.abs(rope.tip().y - 100)).toBeLessThan(2);
  });

  it("re-arms after release so the next tug fires again", () => {
    const rope = make();
    const tug = () => {
      rope.grab(rope.n, 200, 100);
      rope.moveHold(200, 280);
      const fired = run(rope, 0.6);
      rope.release();
      run(rope, 2);
      return fired;
    };
    expect(tug()).toBe(1);
    expect(tug()).toBe(1);
  });

  it("is pushed aside when the pointer brushes it", () => {
    const rope = make();
    run(rope, 1);
    rope.brush(rope.x[8], rope.y[8], 1500, 0);
    run(rope, 0.15);
    expect(rope.tip().x).toBeGreaterThan(203);
  });

  it("retracts above the top edge when lifted", () => {
    const rope = make();
    rope.liftTarget = rope.length + 60;
    run(rope, 2);
    expect(rope.tip().y).toBeLessThan(0);
  });

  it("hangs along whatever way gravity pulls", () => {
    const rope = make();
    rope.pull = { x: 1, y: 0 };
    run(rope, 4);
    expect(rope.tip().x).toBeGreaterThan(280);
    expect(rope.tip().y).toBeLessThan(20);
  });

  it("drifts without gravity instead of dropping", () => {
    const rope = make();
    run(rope, 2);
    rope.pull = { x: 0, y: 0 };
    rope.brush(rope.x[10], rope.y[10], 1500, 0);
    run(rope, 2);
    expect(rope.tip().x).toBeGreaterThan(215);
  });

  it("lies along the top edge when gravity points up", () => {
    const rope = make();
    rope.pull = { x: 0.1, y: -1 };
    run(rope, 4);
    for (let i = 0; i <= rope.n; i++) expect(rope.y[i]).toBeGreaterThanOrEqual(rope.y[0]);
    expect(rope.tip().y).toBeLessThan(5);
  });
});
