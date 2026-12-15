import { AdditiveBlending, CircleGeometry, Color, CylinderGeometry, Mesh, MeshBasicMaterial, type Material } from "three";
import { color, faceted } from "../../../engine/style";
import { orient } from "./art";
import type { Builder, Spot } from "./types";

export function lampTrail(b: Builder, spots: Spot[], tint: string, footMat: Material, size = 1) {
  const foot = faceted(new CylinderGeometry(0.18, 0.22, 0.06, 6).translate(0, 0.03, 0).scale(size, size, size));
  const post = faceted(new CylinderGeometry(0.05, 0.065, 0.3, 6).translate(0, 0.21, 0).scale(size, size, size));
  const cap = faceted(new CylinderGeometry(0.09, 0.14, 0.14, 6).translate(0, 0.43, 0).scale(size, size, size));
  const pool = new CircleGeometry(0.5, 6).rotateX(-Math.PI / 2).translate(0, 0.03, 0).scale(size, size, size);
  const lit = color(tint);
  const dim = lit.clone().multiplyScalar(0.55);
  const lamps = spots.map((at) => {
    const capMat = new MeshBasicMaterial({ color: lit.clone() });
    const poolMat = new MeshBasicMaterial({ color: lit, transparent: true, opacity: 0.2, blending: AdditiveBlending, depthWrite: false });
    for (const m of [new Mesh(foot, footMat), new Mesh(post, footMat), new Mesh(cap, capMat), new Mesh(pool, poolMat)]) {
      orient(m, at, -0.01);
      m.raycast = () => undefined;
      b.add(m);
    }
    return { capMat, poolMat };
  });
  const shade = new Color();
  b.frame((_dt, t) => {
    lamps.forEach((l, i) => {
      const k = b.reduced ? 0.6 : 0.5 + 0.5 * Math.sin(t * 1.8 - i * 0.7);
      l.capMat.color.copy(shade.copy(dim).lerp(lit, k));
      l.poolMat.opacity = 0.08 + 0.14 * k;
    });
  });
}
