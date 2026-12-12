import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { CHARACTER, World } from "../../src/engine/physics3d";
import { HATCH_SHAFT, addHatchShaftColliders, buildHatchShaft, liningTone, rungDepths, rungTone } from "../../src/engine/props/hatchShaft";
import { frameOf, placeOn } from "../../src/engine/portals";
import { shade } from "../../src/worlds/moon/scene/look";

const srgb = (c: THREE.Color) => c.clone().convertLinearToSRGB().toArray();

describe("hatch shaft", () => {
  it("is a 0.96 m tube with a gold rung every 0.42 m down its whole depth", () => {
    const shaft = buildHatchShaft(15.8);
    expect(HATCH_SHAFT.radius).toBe(0.96);
    expect(shaft.depths.length).toBe(38);
    expect(shaft.depths[0]).toBeCloseTo(0.15);
    for (let i = 1; i < shaft.depths.length; i++) expect(shaft.depths[i] - shaft.depths[i - 1]).toBeCloseTo(0.42, 9);
    expect(shaft.depths.at(-1)!).toBeLessThanOrEqual(15.8);
    const pos = shaft.lining.geometry.getAttribute("position");
    for (let i = 0; i < pos.count; i++) expect(Math.hypot(pos.getX(i), pos.getZ(i))).toBeCloseTo(0.96, 5);
    const box = new THREE.Box3().setFromBufferAttribute(pos as THREE.BufferAttribute);
    expect(box.max.y).toBeCloseTo(HATCH_SHAFT.lip);
    expect(box.min.y).toBeCloseTo(-15.8);
    const rungs = new THREE.Box3().setFromBufferAttribute(shaft.rungs.geometry.getAttribute("position") as THREE.BufferAttribute);
    expect(rungs.max.x).toBeLessThan(0.96);
    expect(rungs.min.x).toBeGreaterThan(0.8);
  });

  it("rungs stop where the tube does", () => {
    expect(rungDepths(0.1)).toEqual([]);
    expect(rungDepths(0.18).length).toBe(1);
    expect(rungDepths(21.4).at(-1)!).toBeLessThanOrEqual(21.4);
  });

  it("matches the moon's current lining and rung colours", () => {
    const same = (a: number[], b: number[]) => a.forEach((x, i) => expect(x).toBeCloseTo(b[i], 4));
    for (const s of [0, 2.5, 8, 16]) same(srgb(liningTone(s)), shade("dusk", 1.1 * Math.pow(1 - s / 16, 3.5)));
    for (let i = 0; i < 14; i++) same(srgb(rungTone(0.15 + i * 0.42)), shade("gold", 0.25 + 0.75 * Math.pow(1 - i / 14, 2.5)));
  });

  it("is the same tube on both sides of the shaft edge", () => {
    const moon = buildHatchShaft(15.8);
    const vault = buildHatchShaft(21.4);
    const near = (s: ReturnType<typeof buildHatchShaft>) => s.depths.filter((d) => d < 6);
    expect(near(vault)).toEqual(near(moon));
    for (const s of [moon, vault]) {
      const c = s.lining.geometry.getAttribute("color");
      const pos = s.lining.geometry.getAttribute("position");
      for (let i = 0; i < pos.count; i++) {
        const t = liningTone(HATCH_SHAFT.lip - pos.getY(i));
        expect(c.getX(i)).toBeCloseTo(t.r, 6);
      }
    }
  });

  it("gives every rung a collider that keeps the head out of it", () => {
    const world = new World();
    const shaft = buildHatchShaft(21.4);
    const frame = frameOf("shaft", "vault");
    placeOn(shaft.group, frame);
    const colliders = addHatchShaftColliders(world, shaft);
    expect(colliders.rungs.length).toBe(shaft.depths.length);
    expect(world.meshes.length).toBe(1);
    colliders.rungs.forEach((b, i) => {
      expect(b.kind).toBe("static");
      expect(b.shape).toMatchObject({ type: "hull" });
      expect(b.position.y).toBeCloseTo(frame.origin[1] - shaft.depths[i]);
      expect(b.position.x).toBeCloseTo(HATCH_SHAFT.rung.radius);
      const hit = world.raycast(new THREE.Vector3(0, b.position.y, 0), new THREE.Vector3(1, 0, 0), 2);
      expect(hit?.body).toBe(b);
      expect(hit!.distance).toBeCloseTo(HATCH_SHAFT.rung.radius - HATCH_SHAFT.rung.size[0] / 2, 4);
    });
    const rung = colliders.rungs[5];
    const eye = world.clearance(rung.position.clone().add(new THREE.Vector3(-0.05, 0, 0)), CHARACTER.head);
    expect(HATCH_SHAFT.rung.radius - HATCH_SHAFT.rung.size[0] / 2 - eye.x).toBeGreaterThanOrEqual(CHARACTER.head - 1e-3);
    colliders.remove();
    expect(world.bodies.length).toBe(0);
    expect(world.meshes.length).toBe(0);
  });

  it("follows the moon hatch frame when placed there", () => {
    const world = new World();
    const shaft = buildHatchShaft(15.8);
    const frame = frameOf("shaft", "moon");
    placeOn(shaft.group, frame);
    const { rungs } = addHatchShaftColliders(world, shaft);
    const up = new THREE.Vector3(...frame.up);
    const origin = new THREE.Vector3(...frame.origin);
    rungs.forEach((b, i) => expect(b.position.clone().sub(origin).dot(up)).toBeCloseTo(-shaft.depths[i], 5));
  });
});
