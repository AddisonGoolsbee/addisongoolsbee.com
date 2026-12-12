import { CylinderGeometry, Group, Mesh, OctahedronGeometry, Vector3 } from "three";
import { convexGeometry } from "../../../engine/physics3d";
import { orient, shaded } from "../kit/art";
import { frame, lift } from "../kit/place";
import type { Builder, Spot } from "../kit/types";

export const BORE = { speed: 22, seat: 0.7, near: 3, flight: 6.5, dots: 36, every: 4, h: 1 / 30, height: 0.5 };

export const aimOf = (heading: Vector3, up: Vector3, pitch: number, out = new Vector3()) => out.copy(heading).multiplyScalar(Math.cos(pitch)).addScaledVector(up, Math.sin(pitch)).normalize();

export function bore(b: Builder, spot: Spot, rest: Vector3) {
  const seat = lift(spot, BORE.height);
  b.glint(lift(seat, 0.3));
  const hull = convexGeometry(new CylinderGeometry(0.75, 0.9, BORE.height, 8));
  b.still(hull.shape, lift(spot, BORE.height / 2).at, frame(spot.up));
  const base = shaded(b.kit, new CylinderGeometry(0.75, 0.9, BORE.height, 8).translate(0, BORE.height / 2, 0), "dusk", 0.06);
  orient(base, spot);
  const pivot = new Group();
  const barrel = shaded(b.kit, new CylinderGeometry(0.32, 0.42, 2.2, 8).rotateX(Math.PI / 2).translate(0, 0, -0.7), "gold-deep", 0.06);
  const ring = shaded(b.kit, new CylinderGeometry(0.46, 0.46, 0.18, 8).rotateX(Math.PI / 2).translate(0, 0, -1.72), "gold", 0.04);
  pivot.add(barrel, ring);
  b.add(base, pivot);
  const dot = new OctahedronGeometry(0.11, 0);
  const dots = Array.from({ length: BORE.dots }, () => {
    const m = new Mesh(dot, b.kit.glow("gold"));
    m.visible = false;
    b.add(m);
    return m;
  });
  b.dispose(() => dot.dispose());

  const aim = new Vector3();
  const heading = new Vector3();
  const seated = () => b.character.grounded && b.character.feet.distanceTo(seat.at) < BORE.seat;
  const aimNow = () => aimOf(b.character.heading(heading), b.character.up, b.look.pitch, aim);
  let sat = false;
  b.step(() => {
    sat = seated();
  });
  const off = b.moves.on((e) => {
    if (e.kind !== "jump" || !sat) return;
    b.character.launch(aimNow().clone().multiplyScalar(BORE.speed), BORE.flight);
    b.moves.launched();
    b.note("bore:fire");
  });
  b.dispose(off);

  const p = new Vector3();
  const v = new Vector3();
  const g = new Vector3();
  b.frame(() => {
    const on = b.character.feet.distanceTo(seat.at) < BORE.near;
    pivot.position.copy(seat.at).addScaledVector(seat.up, 1.1);
    if (on) aimNow();
    else aim.copy(rest);
    pivot.lookAt(pivot.position.clone().sub(aim));
    for (const m of dots) m.visible = on;
    if (!on) return;
    p.copy(b.character.body.position);
    v.copy(aim).multiplyScalar(BORE.speed);
    for (let i = 0; i < BORE.dots * BORE.every; i++) {
      v.addScaledVector(b.world.gravityAt(p, g), BORE.h);
      p.addScaledVector(v, BORE.h);
      if (i % BORE.every === BORE.every - 1) dots[(i + 1) / BORE.every - 1].position.copy(p);
    }
  });
  return { seat, aim: aimNow, seated };
}
