import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { CARD_DIR, CARD_DISTANCE, CARD_HEIGHT, CARD_WIDTH, CRATERS, DUST, HATCH, HENGE, LOFT_REACH, PAD, RADIUS, SPAWN, isCraterFloor, ropeFoot, surfaceRadius } from "../../src/worlds/moon/terrain";
import { cardAspect } from "../../src/worlds/moon/scene/card";
import { angleBetween, dot, scale } from "../../src/worlds/moon/vec";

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

describe("fly line", () => {
  it("sizes the card the way its texture is drawn", () => {
    for (const layout of ["wide", "tall"] as const) expect(CARD_HEIGHT[layout]).toBeCloseTo(CARD_WIDTH[layout] * cardAspect(layout), 6);
  });

  it("drops each rope foot under the pulley past the card's lower edge, on clear ground", () => {
    const card = new THREE.Object3D();
    card.position.set(...scale(CARD_DIR, CARD_DISTANCE));
    card.lookAt(0, 0, 0);
    card.updateMatrixWorld();
    for (const layout of ["wide", "tall"] as const) {
      const pulley = new THREE.Vector3(0, -CARD_HEIGHT[layout] / 2 - LOFT_REACH, 0).applyMatrix4(card.matrixWorld).normalize();
      expect(angleBetween(ropeFoot(layout), [pulley.x, pulley.y, pulley.z])).toBeLessThan(1e-6);
      for (const c of CRATERS) expect(angleBetween(c.dir, ropeFoot(layout))).toBeGreaterThan(c.size * 1.4);
    }
  });
});
