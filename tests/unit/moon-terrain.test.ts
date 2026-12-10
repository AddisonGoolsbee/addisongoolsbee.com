import { describe, expect, it } from "vitest";
import { CRATERS, DUST, HATCH, HENGE, PAD, RADIUS, SPAWN, isCraterFloor, surfaceRadius } from "../../src/worlds/moon/terrain";
import { angleBetween, dot } from "../../src/worlds/moon/vec";

describe("moon dust crater", () => {
  it("sits on the far side, away from every landmark", () => {
    expect(dot(DUST, SPAWN)).toBeLessThan(-0.5);
    for (const site of [HATCH, PAD, HENGE]) expect(angleBetween(DUST, site) * RADIUS).toBeGreaterThan(20);
  });

  it("is its own small crater with nothing else on top of it", () => {
    const own = CRATERS.filter((c) => angleBetween(c.dir, DUST) < 1e-6);
    expect(own).toHaveLength(1);
    expect(isCraterFloor(DUST)).toBe(true);
    expect(surfaceRadius(DUST)).toBeLessThan(RADIUS);
    const others = CRATERS.filter((c) => c !== own[0]);
    for (const c of others) expect(angleBetween(c.dir, DUST)).toBeGreaterThan(0.12 + c.size * 1.2);
  });
});
