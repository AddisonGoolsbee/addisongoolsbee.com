// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { HATCH_SHAFT } from "../../src/engine/props/hatchShaft";
import { HATCH_SPEC, closeHatch, createHatch, turnWheel, isPassable, springBack, stepHatch, type Hatch, type HatchEvent } from "../../src/worlds/moon/hatch";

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

  it("unlocks only once the wheel has been turned all the way by hand, then swings open with weight and comes to rest", () => {
    const h = createHatch("closed");
    const full = HATCH_SPEC.spinTurns * Math.PI * 2;
    expect(turnWheel(h, 1)).toBe(1);
    expect(turnWheel(h, -0.5)).toBe(-0.5);
    expect(h.phase).toBe("closed");
    let turned = 0.5;
    while (h.phase === "closed") turned += turnWheel(h, 0.4);
    expect(turned).toBeCloseTo(full, 6);
    expect(stepHatch(h, dt).map((e) => e.type)).toEqual(["unlock"]);
    expect(h.lid).toBeGreaterThan(0);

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

  it("ignores the wheel while the lid is moving or open", () => {
    const h = createHatch("closed");
    turnWheel(h, 100);
    stepHatch(h, 0.2);
    expect(turnWheel(h, 1)).toBe(0);
    runUntil(h, (x) => x.phase === "open");
    expect(turnWheel(h, 1)).toBe(0);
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
    expect(h.wheel).toBe(0);
    turnWheel(h, -100);
    runUntil(h, (x) => x.phase === "open");
    expect(h.phase).toBe("open");
  });
});

describe("the hatch wheel without the key", () => {
  it("gives a little and stops hard, never lifting the lid or wrapping round, and springs back when let go", () => {
    const h = createHatch("closed");
    const seen: number[] = [];
    for (let i = 0; i < 200; i++) {
      turnWheel(h, 0.25, true);
      seen.push(h.wheel);
    }
    expect(Math.max(...seen)).toBeCloseTo(HATCH_SPEC.play, 6);
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeGreaterThanOrEqual(seen[i - 1]);
    expect(h.phase).toBe("closed");
    expect(stepHatch(h, dt)).toEqual([]);
    for (let i = 0; i < 60; i++) springBack(h, dt);
    expect(Math.abs(h.wheel)).toBeLessThan(0.01);
  });

  it("with the key, turning one way only ever moves the wheel on until the hatch unlocks", () => {
    const h = createHatch("closed");
    let last = 0;
    let steps = 0;
    while (h.phase === "closed" && steps++ < 1000) {
      turnWheel(h, 0.2);
      expect(h.wheel).toBeGreaterThan(last);
      last = h.wheel;
    }
    expect(h.phase).toBe("swinging");
  });
});

describe("the open hatch shaft", () => {
  it("has nothing built around the mouth reaching in through its wall", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(new Proxy({}, { get: () => () => ({ addColorStop() {} }) }) as unknown as RenderingContext);
    const { buildHatch } = await import("../../src/worlds/moon/scene/props");
    const { group } = buildHatch();
    vi.restoreAllMocks();
    const p = new THREE.Vector3();
    let inside = 0;
    for (const child of group.children) {
      if (!(child instanceof THREE.Mesh)) continue;
      child.updateMatrix();
      const pos = child.geometry.getAttribute("position");
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(child.matrix);
        if (p.y < HATCH_SHAFT.lip && Math.hypot(p.x, p.z) < HATCH_SHAFT.radius - 1e-4) inside++;
      }
    }
    expect(inside).toBe(0);
  });
});
