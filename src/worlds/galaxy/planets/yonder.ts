import { Box3, BoxGeometry, ConeGeometry, CylinderGeometry, Group, Mesh, Vector3 } from "three";
import { box, zone } from "../../../engine/physics3d";
import { orient, shaded, slab } from "../kit/art";
import { moonlet } from "../kit/d-forms";
import { G, beside, dir, facing, globe, lift, mix, on, toward, vec } from "../kit/place";
import type { Planet } from "../kit/types";
import { HOOP, WICK, YONDER } from "../layout";

const C = YONDER.center;
const R = YONDER.radius;
export const LANDING = toward(C, HOOP.center);

export const PIER = { root: -59.4, seam: -66, tip: -74, top: C.y + R, thick: 0.6, width: 1.8, z: C.z, reach: 0.5, overlap: 0.8, ceiling: 4.6 };
export const BEAT = { period: 4.2, on: 2.6, warn: 0.7 };
export const SPECK = { center: vec(-85.6, PIER.top + 2.3, C.z), radius: 1.1, range: 1.6 };

export const pierOn = (t: number) => t % BEAT.period < BEAT.on;
const warning = (t: number) => {
  const p = t % BEAT.period;
  return p > BEAT.on - BEAT.warn && p < BEAT.on;
};

const span = (x0: number, x1: number) =>
  new Box3(new Vector3(x0, PIER.top - PIER.thick - 0.6, PIER.z - PIER.width / 2 - PIER.reach), new Vector3(x1, PIER.top + PIER.ceiling, PIER.z + PIER.width / 2 + PIER.reach));

export const pierAt = (x: number, h = 0) => ({ at: vec(x, PIER.top + h, PIER.z), up: vec(0, 1, 0) });
export const speckTop = () => on(SPECK.center, SPECK.radius, dir(0, 1, 0));

export const yonder: Planet = {
  id: "yonder",
  name: "Yonder",
  region: "open",
  center: C,
  size: R,
  build(b) {
    globe(b, { center: C, radius: R, tint: "crystal", floor: "lagoon", seed: 31.7, range: 5, detail: 2 });
    const homeDir = facing(C, WICK.center, -0.4);
    b.bloom({ id: "yonder-home", pad: on(C, R, homeDir), to: "wick:yonder", tint: "crystal" });
    b.arrival(b.spot("hoop", beside(C, R, LANDING, 0.4)));
    b.checkpoint(on(C, R, dir(0.42, 1, 0.3)));
    b.glint(on(C, R, mix([LANDING, 1], [dir(1, 0, 0), 1.4], [dir(0, 1, 0), 0.6])));
    b.glint(pierAt((PIER.seam + PIER.tip) / 2, 1.5));

    const length = PIER.root - PIER.tip;
    b.still(box(length, PIER.thick, PIER.width), vec((PIER.root + PIER.tip) / 2, PIER.top - PIER.thick / 2, PIER.z));
    const inner = slab(b.kit, PIER.root - PIER.seam, PIER.thick, PIER.width, "paper-dim", "gold-deep");
    inner.position.set((PIER.root + PIER.seam) / 2, PIER.top - PIER.thick / 2, PIER.z);
    const outer = slab(b.kit, PIER.seam - PIER.tip, PIER.thick, PIER.width, "dusk", "crystal");
    outer.position.set((PIER.seam + PIER.tip) / 2, PIER.top - PIER.thick / 2, PIER.z);
    b.add(inner, outer);
    const down = new Vector3(0, -G, 0);
    b.zone(zone.plane(down, span(PIER.seam - PIER.overlap, -61.2), { priority: 1, name: "yonder" }));
    const far = b.zone(zone.plane(down, span(PIER.tip - 0.3, PIER.seam), { priority: 1, name: "yonder" }));

    const lamp = new BoxGeometry(0.34, 0.08, 0.34);
    const lamps = Array.from({ length: 8 }, (_, i) => {
      const m = new Mesh(lamp, b.kit.glow("crystal"));
      m.position.set(PIER.seam - 0.5 - i * ((PIER.seam - PIER.tip - 1) / 7), PIER.top + 0.03, PIER.z + (i % 2 ? 0.55 : -0.55));
      b.add(m);
      return m;
    });
    for (const s of [-1, 1]) {
      const post = shaded(b.kit, new CylinderGeometry(0.07, 0.09, 1.6, 5).translate(0, 0.8, 0), "paper-dim", 0.04);
      post.position.set(PIER.tip + 0.25, PIER.top, PIER.z + s * (PIER.width / 2 - 0.12));
      const cap = new Mesh(new ConeGeometry(0.14, 0.28, 4).translate(0, 1.74, 0), b.kit.glow("gold"));
      cap.position.copy(post.position);
      b.add(post, cap);
    }

    const speck = moonlet(b, { ...SPECK, priority: 1, tint: "cream", floor: "crystal", seed: 33.1 });
    b.bloom({ id: "yonder-far", pad: on(SPECK.center, SPECK.radius, dir(1, -0.7, 0.3)), to: "wick:yonder", tint: "crystal" });

    const top = speckTop();
    const piece = b.piece("yonder", "Yonder", top);
    const mast = new Group();
    mast.add(shaded(b.kit, new CylinderGeometry(0.05, 0.07, 1.8, 5).translate(0, 0.9, 0), "paper-dim", 0.04, false));
    const pennant = new Mesh(new ConeGeometry(0.25, 0.7, 3).rotateZ(-Math.PI / 2).translate(0.35, 1.55, 0), b.kit.glow(piece.finished ? "gold" : "plum"));
    mast.add(pennant);
    orient(mast, lift(top, -0.02));
    b.add(mast);

    let lit = true;
    b.step(({ t }) => {
      far.on = pierOn(t);
      if (piece.finished || !b.character.grounded || b.character.ground?.body !== speck.body) return;
      piece.done();
    });
    b.frame((_dt, t) => {
      const flicker = warning(t) && Math.sin(t * 40) > 0;
      const on = far.on && !flicker;
      if (on !== lit) {
        lit = on;
        for (const m of lamps) m.material = b.kit.glow(on ? "crystal" : "ink");
      }
      pennant.rotation.y = b.reduced ? 0 : Math.sin(t * 1.7) * 0.3;
      pennant.material = b.kit.glow(piece.finished ? "gold" : "plum");
    });
    b.status(() => ({ yonderPier: far.on }));
  },
};
