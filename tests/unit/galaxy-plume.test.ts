// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Vector3, type Mesh, type Object3D } from "three";
import { PLUME } from "../../src/worlds/galaxy/kit/cues-plume";
import { PLANETS } from "../../src/worlds/galaxy/planets";
import { RISE } from "../../src/worlds/galaxy/planets/ewer";
import { run, setup } from "./galaxy-c-kit";

const plumes = (scene: Object3D) => {
  const out: Object3D[] = [];
  scene.traverse((o) => o.name === "jug-plume" && out.push(o));
  return out;
};

describe("jug plume", () => {
  for (const [id, rise] of [["hoop", PLUME.rise], ["puffball", PLUME.rise], ["ewer", RISE]] as const) {
    it(`puffs seafoam rings straight up from every loose jug on ${id}`, () => {
      const s = setup();
      const planet = PLANETS.find((p) => p.id === id)!;
      const jugs = s.runtime.jugs.filter((j) => j.home.distanceTo(planet.center) < planet.size + 2).map((j) => j.jug.body);
      expect(jugs.length).toBeGreaterThan(0);
      const group = s.scene.getObjectByName(id)!;
      run(s, 1);
      s.runtime.frame(1 / 60, new Vector3());
      for (const body of jugs) {
        const mine = plumes(group).filter((p) => p.userData.body === body);
        expect(mine.length, `${id} jug has one plume`).toBe(1);
        const up = s.world.gravityAt(body.position).negate().normalize();
        const rings = mine[0].children as Mesh[];
        expect(rings.length).toBe(PLUME.rings + 1);
        expect(mine[0].visible).toBe(true);
        expect(Math.min(...rings.map((m) => m.position.distanceTo(body.position))), "a ring sits at the jug").toBeLessThan(0.01);
        for (const m of rings) {
          const d = m.position.clone().sub(body.position);
          const along = d.dot(up);
          expect(d.addScaledVector(up, -along).length(), "rings stay on the jug's local up").toBeLessThan(1e-6);
          expect(along).toBeGreaterThanOrEqual(-1e-6);
          expect(along).toBeLessThanOrEqual(rise);
        }
      }
    });
  }
});
