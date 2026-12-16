// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let queue: Map<number, FrameRequestCallback>;
let next = 0;
let now = 0;

const flush = () => {
  now += 1000 / 60;
  const due = [...queue.values()];
  queue.clear();
  for (const fn of due) fn(now);
  return due.length;
};

describe("the shared stage loop", () => {
  beforeEach(() => {
    vi.resetModules();
    queue = new Map();
    vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => (queue.set(++next, fn), next));
    vi.stubGlobal("cancelAnimationFrame", (id: number) => queue.delete(id));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps one frame chain when a tick wakes the stage while it runs", async () => {
    const { onTick, wakeStage } = await import("../../src/engine/physics2d/loop");
    const off = onTick(() => {
      wakeStage();
      return true;
    });
    const scheduled = Array.from({ length: 120 }, flush);
    expect(Math.max(...scheduled)).toBe(1);
    off();
  });

  it("passes real elapsed time to a tick that wakes the stage every frame", async () => {
    const { onTick, wakeStage } = await import("../../src/engine/physics2d/loop");
    const dts: number[] = [];
    const off = onTick((dt) => {
      dts.push(dt);
      wakeStage();
      return true;
    });
    flush();
    now += 1000 / 60;
    flush();
    expect(dts.at(-1)).toBeCloseTo(2 / 60, 5);
    off();
  });
});
