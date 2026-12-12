import { ConeGeometry, CylinderGeometry, Group, Mesh } from "three";
import { orient, shaded } from "../kit/art";
import { facing, globe, beside, on, toward } from "../kit/place";
import type { Planet } from "../kit/types";
import { HOOP, WICK, YONDER } from "../layout";

const C = YONDER.center;
const R = YONDER.radius;
export const LANDING = toward(C, HOOP.center);

export const yonder: Planet = {
  id: "yonder",
  name: "Yonder",
  region: "open",
  center: C,
  size: R,
  build(b) {
    globe(b, { center: C, radius: R, tint: "crystal", floor: "lagoon", seed: 31.7, hold: 2, range: 5, detail: 1 });
    const homeDir = facing(C, WICK.center, -0.4);
    b.bloom({ id: "yonder-home", pad: on(C, R, homeDir), to: "wick:yonder", tint: "crystal" });
    b.arrival(b.spot("hoop", beside(C, R, LANDING, 0.4)));
    const top = on(C, R, LANDING.clone().negate());
    const piece = b.piece("yonder", "Yonder", top);
    const mast = new Group();
    mast.add(shaded(b.kit, new CylinderGeometry(0.05, 0.07, 1.8, 5).translate(0, 0.9, 0), "paper-dim", 0.04, false));
    const pennant = new Mesh(new ConeGeometry(0.25, 0.7, 3).rotateZ(-Math.PI / 2).translate(0.35, 1.55, 0), b.kit.glow(piece.finished ? "gold" : "plum"));
    mast.add(pennant);
    orient(mast, top);
    b.add(mast);
    b.step(() => {
      if (piece.finished || !b.character.grounded || b.character.feet.distanceTo(C) > R + 0.6) return;
      piece.done();
    });
    b.frame((_dt, t) => {
      pennant.rotation.y = b.reduced ? 0 : Math.sin(t * 1.7) * 0.3;
      pennant.material = b.kit.glow(piece.finished ? "gold" : "plum");
    });
  },
};
