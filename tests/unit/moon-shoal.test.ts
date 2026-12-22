// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { frameOf } from "../../src/engine/portals";
import { BERRY, RING, SHOAL } from "../../src/worlds/galaxy/layout";
import { PERIGEE, fromStation, toMoon } from "../../src/worlds/galaxy/sky";
import { buildShoal } from "../../src/worlds/moon/scene/shoal";
import { POD_SITE } from "../../src/worlds/moon/terrain";

const v = (p: number[]) => new THREE.Vector3(p[0], p[1], p[2]);

describe("galaxy shoal in the moon sky", () => {
  const shoal = buildShoal();

  it("draws every backdrop planet plus the berry and ring planets where the galaxy puts them, at their own size", () => {
    for (const body of [...SHOAL, { id: "berry", ...BERRY }, { id: "ring", ...RING }]) {
      const mesh = shoal.group.getObjectByName(body.id)!;
      expect(mesh, body.id).toBeTruthy();
      expect(mesh.position.distanceTo(toMoon(body.center))).toBeLessThan(1e-6);
      const box = new THREE.Box3().setFromObject(mesh.children.length ? (mesh as THREE.Mesh) : mesh);
      expect(box.getSize(new THREE.Vector3()).length() / 2).toBeGreaterThan(body.radius * 0.9);
    }
  });

  it("hangs Perigee over POD_SITE, and the galaxy's launch pad lands on the moon's", () => {
    expect(toMoon(fromStation(frameOf("pod", "station").origin)).normalize().angleTo(v(POD_SITE))).toBeLessThan(1e-6);
    expect(shoal.perigee.position.distanceTo(toMoon(PERIGEE.position))).toBeLessThan(1e-6);
    shoal.group.updateMatrixWorld(true);
    for (const p of [[0, 0, 0], [30, -10, 20], frameOf("pod", "station").origin]) expect(shoal.perigee.localToWorld(v(p)).distanceTo(toMoon(fromStation(p as [number, number, number])))).toBeLessThan(1e-4);
    expect(toMoon(v(frameOf("moon-pad", "galaxy").origin)).distanceTo(v(frameOf("moon-pad", "moon").origin))).toBeLessThan(1e-4);
  });
});
