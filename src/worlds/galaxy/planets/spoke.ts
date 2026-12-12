import { BoxGeometry, CylinderGeometry, Group, Mesh, OctahedronGeometry, Quaternion, TorusGeometry, Vector3 } from "three";
import { box, frameQuaternion, type Body } from "../../../engine/physics3d";
import { color, faceted, paint } from "../../../engine/style";
import { orient, shaded } from "../kit/art";
import { beside, facing, frame, globe, lift, mix, on, perpendicular, rotateDir, toward } from "../kit/place";
import type { Planet, Spot } from "../kit/types";
import { LODESTONE, SPOKE, WICK } from "../layout";

const C = SPOKE.center;
const R = SPOKE.radius;
export const RAIL = { normal: mix([toward(C, WICK.center), 1], [toward(C, LODESTONE.center), 1]), speed: 3, cars: 3, gap: 3.2, width: 1.3, height: 1.8, length: 2.6, deck: 0.25 };
const U = perpendicular(RAIL.normal);
const V = RAIL.normal.clone().cross(U).normalize();
const RIDE = R + RAIL.deck + RAIL.height / 2;
const OMEGA = RAIL.speed / RIDE;
export const LEDGE = { angle: 2.4, side: 2.1, height: 6.3, top: 1.3 };

export const railDir = (angle: number, out = new Vector3()) => out.copy(U).multiplyScalar(Math.cos(angle)).addScaledVector(V, Math.sin(angle)).normalize();
const tangent = (angle: number) => railDir(angle + Math.PI / 2);

export function carPose(i: number, t: number, at = new Vector3(), q = new Quaternion()) {
  const angle = OMEGA * t - (i * RAIL.gap) / RIDE;
  const up = railDir(angle);
  at.copy(C).addScaledVector(up, RIDE);
  return { at, q: frameQuaternion(up, tangent(angle), q), angle };
}

export const ledgeSpot = (): Spot => {
  const up = rotateDir(railDir(LEDGE.angle), tangent(LEDGE.angle), LEDGE.side / R);
  return lift(on(C, R, up), LEDGE.height);
};

export const spoke: Planet = {
  id: "spoke",
  name: "Spoke",
  region: "open",
  center: C,
  size: R,
  build(b) {
    globe(b, { center: C, radius: R, tint: "moon", floor: "paper-dim", seed: 71.1, hold: 10, range: 16 });
    const rail = new Mesh(new TorusGeometry(R + 0.1, 0.09, 3, 64), b.kit.glow("gold-deep"));
    rail.position.copy(C);
    rail.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), RAIL.normal);
    b.add(rail);
    const sleepers = new BoxGeometry(1.5, 0.08, 0.25);
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const m = new Mesh(sleepers, b.kit.glow("dusk"));
      m.position.copy(C).addScaledVector(railDir(a), R + 0.02);
      frameQuaternion(railDir(a), tangent(a), m.quaternion);
      b.add(m);
    }
    b.dispose(() => sleepers.dispose());

    b.arrival(b.spot("lodestone", on(C, R, facing(C, LODESTONE.center, 0))));
    const home = facing(C, WICK.center, 0.2);
    b.bloom({ id: "spoke-home", pad: on(C, R, home), to: "wick:spoke", tint: "seafoam" });
    b.spot("wick", beside(C, R, home, 1.9));

    const cars = Array.from({ length: RAIL.cars }, (_, i) => {
      const pose = carPose(i, 0);
      const body: Body = b.body({ shape: box(RAIL.width, RAIL.height, RAIL.length), kind: "kinematic", position: pose.at.clone(), quaternion: pose.q.clone(), friction: 0.95, restitution: 0.02, grabbable: false, name: `spoke-car-${i}` });
      const g = new Group();
      g.add(shaded(b.kit, paint(faceted(new BoxGeometry(RAIL.width, RAIL.height, RAIL.length, 1, 2, 2)), i === 0 ? "berry" : "lagoon", 0.06, (c) => (c.y > RAIL.height / 2 - 0.05 ? color("cream") : Math.abs(c.y) < 0.25 ? color("gold") : null)), i === 0 ? "berry" : "lagoon", 0.04));
      b.add(g);
      b.world.bind(body, g);
      return body;
    });

    const ledge = ledgeSpot();
    const pillarH = LEDGE.height;
    const pillar = shaded(b.kit, new CylinderGeometry(0.55, 0.75, pillarH, 7).translate(0, pillarH / 2, 0), "dusk", 0.06);
    const base = on(C, R, ledge.up);
    orient(pillar, base);
    b.add(pillar);
    b.still(box(1.1, pillarH, 1.1), lift(base, pillarH / 2).at, frame(base.up));
    b.still(box(LEDGE.top * 2, 0.3, LEDGE.top * 2), lift(ledge, -0.15).at, frame(ledge.up));
    const cap = shaded(b.kit, new BoxGeometry(LEDGE.top * 2, 0.3, LEDGE.top * 2).translate(0, -0.15, 0), "gold-deep", 0.05);
    orient(cap, ledge);
    b.add(cap);
    const piece = b.piece("spoke", "Spoke", ledge);
    const token = new Mesh(faceted(new OctahedronGeometry(0.24, 0)), b.kit.glow(piece.finished ? "paper-dim" : "gold"));
    orient(token, ledge, 0.6);
    b.add(token);

    const at = new Vector3();
    const q = new Quaternion();
    b.step(({ h, t }) => {
      cars.forEach((body, i) => {
        const pose = carPose(i, t, at, q);
        body.drive(pose.at, pose.q, h);
      });
      const touch = b.character.body.position.clone().addScaledVector(b.character.up, -b.character.ride * 0.4);
      if (!piece.finished && touch.distanceTo(lift(ledge, 0.6).at) < 1.1) piece.done();
    });
    b.frame((_dt, t) => {
      token.rotation.y = b.reduced ? 0 : t * 1.6;
      token.material = b.kit.glow(piece.finished ? "paper-dim" : "gold");
    });
    b.status(() => ({ spokeCar: Number(cars[0].position.distanceTo(ledge.at).toFixed(1)) }));
  },
};
