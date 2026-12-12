import { CylinderGeometry, Group, OctahedronGeometry } from "three";
import { pocket } from "../../../pocket";
import { registerGalaxy } from "../../../pocket/galaxy";
import { halo, orient, shaded, type Kit } from "../kit/art";
import { beside, facing, globe, mix, on } from "../kit/place";
import type { Planet } from "../kit/types";
import { MOTE, SPRIG } from "../layout";

function spareWick(kit: Kit) {
  const g = new Group();
  g.add(shaded(kit, new CylinderGeometry(0.05, 0.06, 0.5, 5).translate(0, 0.25, 0), "cream", 0.05, false));
  g.add(shaded(kit, new OctahedronGeometry(0.09, 0).translate(0, 0.55, 0), "gold", 0.05, false));
  return g;
}

export const mote: Planet = {
  id: "mote",
  name: "Mote",
  region: "hidden",
  center: MOTE.center,
  size: MOTE.radius,
  build(b) {
    registerGalaxy(pocket);
    const c = MOTE.center;
    const r = MOTE.radius;
    globe(b, { center: c, radius: r, tint: "cream", floor: "gold", seed: 21.3, hold: 2, range: 6, detail: 1 });
    const homeDir = facing(c, SPRIG.center, 0.3);
    b.bloom({ id: "mote-home", pad: on(c, r, homeDir), to: "sprig:mote", tint: "seafoam" });
    b.arrival(b.spot("sprig", beside(c, r, homeDir, 1.7)));
    const far = homeDir.clone().negate();
    b.beacon("mote", "Mote", on(c, r, mix([far, 1], [homeDir.clone().cross(far.clone().set(0, 1, 0)).normalize(), 0.6])));
    b.find("galaxy-wick", "Spare wick", spareWick(b.kit), on(c, r, mix([far, 1], [homeDir.clone().cross(far.clone().set(0, 1, 0)).normalize(), -0.8])));
    const ring = halo("gold", r + 0.9, 0.35);
    orient(ring, on(c, 0, homeDir));
    b.add(ring);
    b.frame((dt) => (ring.rotation.z += dt * (b.reduced ? 0.05 : 0.4)));
  },
};
