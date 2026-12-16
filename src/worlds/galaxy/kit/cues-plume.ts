import { AdditiveBlending, Group, Mesh, MeshBasicMaterial, TorusGeometry, Vector3 } from "three";
import type { Jug } from "../../../engine/props/jug";
import { color } from "../../../engine/style";
import type { Builder } from "./types";

export const PLUME = { rings: 4, rise: 12, period: 3.4, calm: 7, grow: 2.6, tint: "seafoam" };

const Z = new Vector3(0, 0, 1);

export function plume(b: Builder, jug: Jug, rise = PLUME.rise, tint = PLUME.tint) {
  const group = new Group();
  group.name = "jug-plume";
  group.userData.body = jug.body;
  const geo = new TorusGeometry(0.42, 0.045, 4, 20);
  const rings = Array.from({ length: PLUME.rings + 1 }, () => {
    const m = new Mesh(geo, new MeshBasicMaterial({ color: color(tint), transparent: true, blending: AdditiveBlending, depthWrite: false }));
    m.raycast = () => undefined;
    group.add(m);
    return m;
  });
  b.add(group);
  const up = new Vector3();
  b.frame((_dt, t) => {
    b.world.gravityAt(jug.body.position, up).negate();
    group.visible = !jug.body.held && up.lengthSq() > 0;
    if (!group.visible) return;
    up.normalize();
    rings.forEach((m, i) => {
      const s = i === PLUME.rings ? 0 : (t / (b.reduced ? PLUME.calm : PLUME.period) + i / PLUME.rings) % 1;
      m.position.copy(jug.body.position).addScaledVector(up, s * rise);
      m.quaternion.setFromUnitVectors(Z, up);
      m.scale.setScalar(1 + PLUME.grow * s);
      (m.material as MeshBasicMaterial).opacity = i === PLUME.rings ? 0.85 : Math.min(0.85, s * 8, (1 - s) * 3.5);
    });
  });
  return group;
}
