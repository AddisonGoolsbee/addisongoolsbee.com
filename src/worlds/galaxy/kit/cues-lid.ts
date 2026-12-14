import { AdditiveBlending, BoxGeometry, CircleGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, Vector3 } from "three";
import { convex, type Body } from "../../../engine/physics3d";
import { color } from "../../../engine/style";
import { orient, shaded } from "./art";
import { frame, lift } from "./place";
import type { Builder, Spot } from "./types";

export const LID = { radius: 0.56, collar: 0.66, low: 0.3, high: 0.46, deep: 1.6, rattle: 0.5 };

const hull = (radius: number, height: number) => {
  const pts: Vector3[] = [];
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    for (const y of [-0.2, height]) pts.push(new Vector3(Math.cos(a) * radius, y, Math.sin(a) * radius));
  }
  return convex(pts);
};

export function poundLid(b: Builder, base: Spot) {
  const q = frame(base.up);
  const solid = (height: number) => {
    const h = hull(LID.collar, height);
    return b.still(h.shape, base.at.clone().add(h.center.clone().applyQuaternion(q)), q);
  };
  const collar = shaded(b.kit, new CylinderGeometry(LID.collar, LID.collar + 0.08, LID.low + 0.2, 9).translate(0, (LID.low - 0.2) / 2, 0), "dusk", 0.08);
  orient(collar, base, 0, 0.4);
  const leakMat = new MeshBasicMaterial({ color: color("gold"), transparent: true, opacity: 0.5, blending: AdditiveBlending, depthWrite: false });
  const hole = new Mesh(new CircleGeometry(LID.collar - 0.08, 12).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: color("abyss") }));
  orient(hole, lift(base, LID.low + 0.005));
  const leak = new Mesh(new CircleGeometry(LID.radius + 0.04, 12).rotateX(-Math.PI / 2), leakMat);
  orient(leak, lift(base, LID.low + 0.01));
  const lid = new Group();
  lid.add(shaded(b.kit, new CylinderGeometry(LID.radius, LID.radius, 0.12, 12).translate(0, 0.06, 0), "#b07a45", 0.05));
  for (const x of [-0.22, 0.22]) lid.add(shaded(b.kit, new BoxGeometry(0.06, 0.03, LID.radius * 1.7).translate(x, 0.13, 0), "#7a5a2e", 0, false));
  lid.add(shaded(b.kit, new CylinderGeometry(0.11, 0.13, 0.1, 6).translate(0, 0.17, 0), "#d9b27c", 0.04));
  lid.position.z = -LID.radius;
  const hinge = new Group();
  hinge.position.z = LID.radius;
  hinge.add(lid);
  const holder = new Group();
  holder.add(hinge);
  const seat = lift(base, LID.low + 0.02);
  orient(holder, seat, 0, 0.4);
  b.add(collar, hole, leak, holder);

  const spot: Spot = lift(base, -LID.deep);
  b.glint(spot);
  let body: Body | null = solid(LID.high);
  let rattle = -1;
  let fly = -1;
  const off = b.moves.on((e) => {
    if (!body || (e.kind !== "land" && e.kind !== "slam") || b.character.ground?.body !== body) return;
    if (e.kind === "land") {
      rattle = 0;
      b.note("wick:rattle");
      return;
    }
    b.world.remove(body);
    body = null;
    solid(LID.low);
    fly = 0;
    b.note("wick:pop");
  });
  b.dispose(off);

  const ajar = 0.16;
  b.frame((dt, t) => {
    if (fly < 0) {
      if (rattle >= 0) rattle += dt;
      const k = rattle >= 0 && rattle < LID.rattle ? 1 - rattle / LID.rattle : 0;
      hinge.rotation.x = ajar + (b.reduced ? 0 : 0.14 * k * Math.abs(Math.sin(rattle * 38)));
      leakMat.opacity = 0.35 + 0.15 * Math.sin(t * 3) + 0.5 * k;
      return;
    }
    const k = Math.min(1, fly / 0.9);
    hinge.rotation.x = ajar + (b.reduced ? 0 : k * 9);
    holder.position.copy(seat.at).addScaledVector(seat.up, k * 3.2 - k * k * 2);
    holder.scale.setScalar(Math.max(0.01, 1 - k * k));
    holder.visible = k < 1;
    leakMat.opacity = Math.max(0, 0.9 - fly * 0.6);
  });
  b.step(({ h }) => {
    if (fly < 0 || fly > 1) return;
    fly += h;
    const rise = Math.min(1, fly / 0.7);
    spot.at.copy(base.at).addScaledVector(base.up, -LID.deep + (LID.deep + LID.low) * rise * (2 - rise));
  });
  b.status(() => ({ wickLid: body ? "shut" : "open" }));
}
