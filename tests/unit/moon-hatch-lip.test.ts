// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import * as THREE from "three";
import { World } from "../../src/engine/physics3d";

it("a ray straight down onto the hatch lip lands on the lip everywhere, seams between its segments included", async () => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(new Proxy({}, { get: () => () => ({ addColorStop() {} }) }) as unknown as RenderingContext);
  const { buildHatch, COLLAR_SEGMENTS } = await import("../../src/worlds/moon/scene/props");
  const { addCollar } = await import("../../src/worlds/moon/physics");
  const { collar, group } = buildHatch();
  vi.restoreAllMocks();
  group.updateMatrixWorld(true);
  const world = new World({ gravity: [] });
  addCollar(world, collar);
  const missed: string[] = [];
  let rays = 0;
  for (let cm = 100; cm <= 153; cm++) {
    const r = cm / 100;
    const steps = Math.ceil((2 * Math.PI * r) / COLLAR_SEGMENTS / 0.01) * COLLAR_SEGMENTS;
    for (let k = 0; k < steps; k++) {
      const phi = (k / steps) * Math.PI * 2;
      const from = collar.localToWorld(new THREE.Vector3(Math.sin(phi) * r, 1, Math.cos(phi) * r));
      const hit = world.raycast(from, from.clone().normalize().negate(), 3.5, (b) => !b.dynamic);
      rays++;
      if (hit?.body?.kind !== "static") missed.push(`r ${r} at ${((phi * 180) / Math.PI).toFixed(2)} deg`);
    }
  }
  expect(rays).toBeGreaterThan(40_000);
  expect(missed).toEqual([]);
});
