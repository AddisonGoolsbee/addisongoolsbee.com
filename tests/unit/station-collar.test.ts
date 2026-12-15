import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { COLLAR, buildExterior } from "../../src/worlds/station/exterior";

describe("Perigee's docking collar hatch", () => {
  const mesh = buildExterior();
  const pos = mesh.geometry.getAttribute("position");
  const col = mesh.geometry.getAttribute("color");
  const face = (side: -1 | 1) => {
    const colors = new Set<string>();
    const normals = new Set<string>();
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const z = side > 0 ? COLLAR.outer : COLLAR.inner;
    for (let i = 0; i < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i);
      b.fromBufferAttribute(pos, i + 1);
      c.fromBufferAttribute(pos, i + 2);
      const mid = a.clone().add(b).add(c).divideScalar(3);
      if (Math.hypot(mid.x, mid.y - COLLAR.y) > 0.98 || Math.abs(mid.z - z) > 0.12) continue;
      const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      if (n.z * side < 0.2) continue;
      normals.add(n.toArray().map((v) => v.toFixed(2)).join());
      colors.add([col.getX(i), col.getY(i), col.getZ(i)].map((v) => v.toFixed(3)).join());
    }
    return { colors: colors.size, normals: normals.size };
  };

  for (const side of [1, -1] as const) {
    it(`is shaded with seams, a rim and bolts on its ${side > 0 ? "outer" : "inner"} face, not one flat grey disc`, () => {
      const f = face(side);
      expect(f.normals).toBeGreaterThan(12);
      expect(f.colors).toBeGreaterThan(12);
    });
  }
});
