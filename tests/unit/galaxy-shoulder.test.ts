// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { PerspectiveCamera, Vector3 } from "three";
import { Look } from "../../src/engine/look";
import type { Body } from "../../src/engine/physics3d";
import { RIG, createRig } from "../../src/worlds/galaxy/rig";
import type { Spot } from "../../src/worlds/galaxy/kit/types";
import { RADII, pebbleCenters } from "../../src/worlds/galaxy/planets/pebbles";
import { TOWER } from "../../src/worlds/galaxy/planets/tick";
import { setup, stand, type S } from "./galaxy-c-kit";

const top = (c: Vector3, r: number, d: Vector3): Spot => ({ at: c.clone().addScaledVector(d, r), up: d.clone() });

function sweep(s: S, planet: string, spot: Spot) {
  stand(s, planet, spot, 0.6);
  const camera = new PerspectiveCamera(62, 1.6, 0.05, 50);
  const look = new Look();
  look.pitchRange = [-1.2, 1.0];
  const rig = createRig(camera, s.character, s.world, look);
  const mine = (b: Body) => b !== s.character.body && b !== s.character.legs;
  const inside = (p: Vector3) => s.world.clearance(p, 0.05, mine, new Vector3()).distanceTo(p) > 1e-4;
  const bad: string[] = [];
  let shifted = 0;
  for (let yaw = 0; yaw < 360; yaw += 20)
    for (const pitch of [-1.2, -0.6, 0, 0.5, 1.0]) {
      look.set((yaw * Math.PI) / 180, pitch);
      rig.update(1 / 60, { alpha: 1, fov: 62, flying: false, sprinting: false, reduced: false, snap: true });
      const plain = inside(camera.position);
      for (let i = 0; i < 30; i++) rig.update(1 / 60, { alpha: 1, fov: 62, flying: false, sprinting: false, reduced: false, shoulder: true });
      shifted = Math.max(shifted, rig.offset.length());
      if (!plain && inside(camera.position)) bad.push(`${planet} yaw ${yaw} pitch ${pitch}`);
    }
  return { bad, shifted };
}

describe("over the shoulder camera while holding", () => {
  it("never puts the camera inside a pebble", () => {
    const s = setup();
    const cs = pebbleCenters();
    for (const [i, d] of [
      [1, new Vector3(0, 1, 0)],
      [2, new Vector3(0.3, 1, 0.2).normalize()],
      [4, new Vector3(-0.4, 1, 0).normalize()],
    ] as [number, Vector3][]) {
      const { bad, shifted } = sweep(s, "pebbles", top(cs[i], RADII[i], d));
      expect(bad).toEqual([]);
      expect(shifted).toBeGreaterThan(0.5);
    }
  });

  it("never puts the camera inside Tick's tower, gallery or ground, standing against the tower", () => {
    const s = setup();
    for (const az of [0, 1.2, 2.4, -1.6]) {
      const { bad } = sweep(s, "tick", TOWER.frame.spot(0.24, az));
      expect(bad).toEqual([]);
    }
  });

  it("eases over in about a quarter second and snaps under reduced motion", () => {
    const s = setup();
    stand(s, "tick", TOWER.frame.spot(0.87, 0), 0.6);
    const camera = new PerspectiveCamera(62, 1.6, 0.05, 50);
    const rig = createRig(camera, s.character, s.world, new Look());
    const o = { alpha: 1, fov: 62, flying: false, sprinting: false, reduced: false, snap: true };
    rig.update(1 / 60, o);
    const full = Math.hypot(RIG.side, RIG.rise);
    rig.update(0.1, { ...o, snap: false, shoulder: true });
    expect(rig.offset.length()).toBeLessThan(full * 0.6);
    rig.update(0.16, { ...o, snap: false, shoulder: true });
    expect(rig.offset.length()).toBeCloseTo(full, 3);
    rig.update(0.3, { ...o, snap: false });
    expect(rig.offset.length()).toBe(0);
    rig.update(1 / 60, { ...o, snap: false, reduced: true, shoulder: true });
    expect(rig.offset.length()).toBeCloseTo(full, 3);
  });
});
