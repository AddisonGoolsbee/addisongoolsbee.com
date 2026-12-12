import { CylinderGeometry, Group } from "three";
import { pocket } from "../../../pocket";
import { registerGalaxy } from "../../../pocket/galaxy";
import { halo, orient, shaded, type Kit } from "../kit/art";
import { beside, dir, facing, globe, mix, on } from "../kit/place";
import type { Planet } from "../kit/types";
import { LULL, WICK } from "../layout";

function hum(kit: Kit) {
  const g = new Group();
  g.add(shaded(kit, new CylinderGeometry(0.2, 0.2, 0.05, 9).translate(0, 0.03, 0), "plum", 0.05, false));
  g.add(shaded(kit, new CylinderGeometry(0.08, 0.08, 0.07, 6).translate(0, 0.07, 0), "crystal", 0.05, false));
  return g;
}

export const lull: Planet = {
  id: "lull",
  name: "Lull",
  region: "hidden",
  center: LULL.center,
  size: LULL.radius,
  build(b) {
    registerGalaxy(pocket);
    const c = LULL.center;
    const r = LULL.radius;
    globe(b, { center: c, radius: r, tint: "plum", floor: "dusk", seed: 22.7, hold: 2, range: 7, detail: 1 });
    const homeDir = facing(c, WICK.center, 0.3);
    b.bloom({ id: "lull-home", pad: on(c, r, homeDir), to: "wick:lull", tint: "lagoon" });
    b.arrival(b.spot("wick", beside(c, r, homeDir, 1.8)));
    b.beacon("lull", "Lull", on(c, r, mix([homeDir, -1], [dir(0, 1, 0), 0.7])));
    b.find("galaxy-hum", "Kept hum", hum(b.kit), on(c, r, mix([homeDir, -0.3], [dir(0, -1, 0), 1])));
    for (let i = 0; i < 3; i++) b.glint(on(c, r, mix([homeDir, 1 - i], [dir(1, 0, 0), 0.6 + i * 0.3], [dir(0, 1, 0), 0.3])));
    const rings = [0, 1, 2].map((i) => {
      const ring = halo("crystal", r + 0.6 + i * 0.5, 0.3 - i * 0.08);
      orient(ring, on(c, 0, dir(0.2, 1, 0.1)));
      b.add(ring);
      return ring;
    });
    b.frame((_dt, t) => rings.forEach((ring, i) => ring.scale.setScalar(1 + (b.reduced ? 0 : 0.06 * Math.sin(t * 0.8 - i * 0.9)))));
  },
};
