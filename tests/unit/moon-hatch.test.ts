import { describe, expect, it } from "vitest";
import { HATCH_SPEC, closeHatch, createHatch, interactHatch, isPassable, stepHatch, type Hatch, type HatchEvent } from "../../src/worlds/moon/hatch";

const dt = 1 / 60;

function runUntil(h: Hatch, done: (h: Hatch) => boolean, limit = 10) {
  const events: HatchEvent[] = [];
  const phases = new Set<string>([h.phase]);
  let maxLid = h.lid;
  let minLid = h.lid;
  let t = 0;
  while (!done(h) && t < limit) {
    events.push(...stepHatch(h, dt));
    phases.add(h.phase);
    maxLid = Math.max(maxLid, h.lid);
    minLid = Math.min(minLid, h.lid);
    t += dt;
  }
  return { events, phases, maxLid, minLid, t };
}

describe("hatch", () => {
  it("stays shut until someone turns the wheel", () => {
    const h = createHatch("closed");
    expect(runUntil(h, () => false, 2).events).toEqual([]);
    expect(h.phase).toBe("closed");
    expect(isPassable(h)).toBe(false);
  });

  it("spins the wheel, unlocks, swings open with weight and comes to rest", () => {
    const h = createHatch("closed");
    expect(interactHatch(h)).toBe(true);
    expect(h.phase).toBe("spinning");
    const spin = runUntil(h, (x) => x.phase !== "spinning");
    expect(spin.t).toBeCloseTo(HATCH_SPEC.spinTime, 1);
    expect(spin.events.map((e) => e.type)).toEqual(["unlock"]);
    expect(h.wheel).toBeCloseTo(HATCH_SPEC.spinTurns * Math.PI * 2, 6);
    expect(h.lid).toBe(0);

    const swing = runUntil(h, (x) => x.phase === "open");
    expect(h.phase).toBe("open");
    expect(swing.t).toBeGreaterThan(0.6);
    expect(swing.t).toBeLessThan(4);
    expect(swing.maxLid).toBeLessThanOrEqual(HATCH_SPEC.stop);
    expect(h.lid).toBe(HATCH_SPEC.stop);
    const slams = swing.events.filter((e) => e.type === "slam");
    expect(slams.length).toBeGreaterThanOrEqual(2);
    expect(slams[1].strength).toBeLessThan(slams[0].strength);
    expect(swing.events.at(-1)?.type).toBe("rest");
    expect(isPassable(h)).toBe(true);
  });

  it("ignores the wheel while it is already moving or open", () => {
    const h = createHatch("closed");
    interactHatch(h);
    stepHatch(h, 0.2);
    expect(interactHatch(h)).toBe(false);
    runUntil(h, (x) => x.phase === "open");
    expect(interactHatch(h)).toBe(false);
  });

  it("slams shut from open, bounces, and locks closed", () => {
    const h = createHatch("open");
    expect(closeHatch(h)).toBe(true);
    const close = runUntil(h, (x) => x.phase === "closed");
    expect(h.phase).toBe("closed");
    expect(h.lid).toBe(0);
    expect(close.minLid).toBe(0);
    const slams = close.events.filter((e) => e.type === "slam");
    expect(slams[0].strength).toBeGreaterThan(3);
    expect(close.t).toBeLessThan(4);
    expect(closeHatch(h)).toBe(false);
  });

  it("can be opened again after closing", () => {
    const h = createHatch("open");
    closeHatch(h);
    runUntil(h, (x) => x.phase === "closed");
    expect(interactHatch(h)).toBe(true);
    runUntil(h, (x) => x.phase === "open");
    expect(h.phase).toBe("open");
  });
});
