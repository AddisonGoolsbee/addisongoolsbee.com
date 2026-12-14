import { BoxGeometry, CylinderGeometry, Group, IcosahedronGeometry, Mesh, OctahedronGeometry, Quaternion, TorusGeometry, Vector3 } from "three";
import { box, frameQuaternion, sphere, zone, type Body } from "../../../engine/physics3d";
import { color, faceted, paint, rock, withOutline } from "../../../engine/style";
import { halo, orient, shaded } from "../kit/art";
import { createCarry } from "../kit/e-ice";
import { G, beside, facing, globe, lift, mix, on, perpendicular, toward } from "../kit/place";
import type { Planet, Spot } from "../kit/types";
import { LODESTONE, SPOKE, WICK } from "../layout";

const C = SPOKE.center;
const R = SPOKE.radius;
export const RAIL = { normal: mix([toward(C, WICK.center), 1], [toward(C, LODESTONE.center), 1]), speed: 4, cars: 3, gap: 3.2, width: 1.3, height: 1.8, length: 2.6, deck: 0.25 };
const U = perpendicular(RAIL.normal);
const V = RAIL.normal.clone().cross(U).normalize();
const RIDE = R + RAIL.deck + RAIL.height / 2;
export const ROOF = RAIL.deck + RAIL.height;
const OMEGA = RAIL.speed / RIDE;

export const railDir = (angle: number, out = new Vector3()) => out.copy(U).multiplyScalar(Math.cos(angle)).addScaledVector(V, Math.sin(angle)).normalize();
const tangent = (angle: number) => railDir(angle + Math.PI / 2);
const toLodestone = toward(C, LODESTONE.center);
export const STATION = { angle: Math.atan2(toLodestone.dot(V), toLodestone.dot(U)), side: 2.3, size: 3, height: 1 };

export type GateKind = "hurdle" | "arch";
export const GATES: { at: number; kind: GateKind }[] = [
  { at: 0.95, kind: "hurdle" },
  { at: 1.65, kind: "arch" },
  { at: 2.3, kind: "hurdle" },
  { at: 2.9, kind: "arch" },
  { at: 3.02, kind: "arch" },
  { at: 3.14, kind: "arch" },
  { at: 3.75, kind: "hurdle" },
];
export const GATE = { post: 0.18, side: RAIL.width / 2 + 0.45, bar: [0.3, 0.75] as const, lintel: [1.3, 1.8] as const };
export const PIP = { at: 4.55, radius: 1.4, height: ROOF + 2.95 + 1.4, range: 1.6 };
export const LEDGE = { side: 3.8, height: PIP.height + PIP.radius - 0.25, top: 1.25 };

export function carPose(i: number, t: number, at = new Vector3(), q = new Quaternion()) {
  const angle = STATION.angle - 0.6 + OMEGA * t - (i * RAIL.gap) / RIDE;
  const up = railDir(angle);
  at.copy(C).addScaledVector(up, RIDE);
  return { at, q: frameQuaternion(up, tangent(angle), q), angle };
}

const across = (angle: number, side: number, height: number) => {
  const up = railDir(angle);
  return C.clone().addScaledVector(up, R + height).addScaledVector(RAIL.normal, side);
};

export const pipCenter = () => across(STATION.angle + PIP.at, 0, PIP.height);
export const ledgeSpot = (): Spot => {
  const up = railDir(STATION.angle + PIP.at).multiplyScalar(R + LEDGE.height).addScaledVector(RAIL.normal, LEDGE.side).normalize();
  return { at: C.clone().addScaledVector(up, R + LEDGE.height), up };
};
export const stationSpot = (): Spot => {
  const at = across(STATION.angle, STATION.side, STATION.height);
  return { at, up: at.clone().sub(C).normalize() };
};

export const spoke: Planet = {
  id: "spoke",
  name: "Spoke",
  region: "open",
  center: C,
  size: R,
  build(b) {
    globe(b, { center: C, radius: R, tint: "moon", floor: "paper-dim", seed: 71.1, range: 16 });
    const rail = new Mesh(new TorusGeometry(R + 0.1, 0.09, 3, 96), b.kit.glow("gold-deep"));
    rail.position.copy(C);
    rail.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), RAIL.normal);
    b.add(rail);
    const sleepers = new BoxGeometry(1.5, 0.08, 0.25);
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      const m = new Mesh(sleepers, b.kit.glow("dusk"));
      m.position.copy(C).addScaledVector(railDir(a), R + 0.02);
      frameQuaternion(railDir(a), tangent(a), m.quaternion);
      b.add(m);
    }
    b.dispose(() => sleepers.dispose());

    const station = stationSpot();
    const sq = frameQuaternion(station.up, tangent(STATION.angle));
    b.still(box(STATION.size, STATION.height + 0.5, STATION.size), lift(station, -(STATION.height + 0.5) / 2).at, sq);
    const deck = withOutline(new Mesh(paint(faceted(new BoxGeometry(STATION.size, STATION.height + 0.5, STATION.size, 2, 1, 2)), "dusk", 0.06, (c) => (c.y > (STATION.height + 0.5) / 2 - 0.01 ? color("cream") : null)).translate(0, -(STATION.height + 0.5) / 2, 0), b.kit.lit));
    deck.position.copy(station.at);
    deck.quaternion.copy(sq);
    b.add(deck);
    b.arrival(b.spot("lodestone", lift(station, 0)));
    const home = facing(C, WICK.center, 0.2);
    b.bloom({ id: "spoke-home", pad: on(C, R, home), to: "wick:spoke", tint: "seafoam" });
    b.spot("wick", beside(C, R, home, 1.9));

    const post = new CylinderGeometry(GATE.post, GATE.post * 1.3, 1, 6).translate(0, 0.5, 0);
    b.dispose(() => post.dispose());
    for (const g of GATES) {
      const angle = STATION.angle + g.at;
      const up = railDir(angle);
      const q = frameQuaternion(up, tangent(angle));
      const [lo, hi] = g.kind === "hurdle" ? GATE.bar : GATE.lintel;
      const span = GATE.side * 2 + GATE.post * 2;
      const beamAt = C.clone().addScaledVector(up, R + ROOF + (lo + hi) / 2);
      const thick = g.kind === "hurdle" ? 0.32 : 0.6;
      b.still(box(span, hi - lo, thick), beamAt, q, { name: `spoke-${g.kind}` });
      const beam = withOutline(new Mesh(paint(faceted(new BoxGeometry(span, hi - lo, thick, 4, 2, 1)), g.kind === "hurdle" ? "berry" : "dusk", 0.05, (c) => (Math.abs(c.x) > span / 2 - 0.4 ? color("gold") : null)), b.kit.lit));
      beam.position.copy(beamAt);
      beam.quaternion.copy(q);
      b.add(beam);
      for (const s of [-1, 1]) {
        const foot = C.clone().addScaledVector(up, R).addScaledVector(RAIL.normal, s * (GATE.side + GATE.post));
        const tall = ROOF + hi;
        b.still(box(GATE.post * 2, tall, GATE.post * 2), foot.clone().addScaledVector(up, tall / 2), q);
        const m = shaded(b.kit, post.clone().scale(1, tall, 1), "ink", 0.04);
        m.position.copy(foot);
        m.quaternion.copy(q);
        b.add(m);
      }
    }

    const cars = Array.from({ length: RAIL.cars }, (_, i) => {
      const pose = carPose(i, 0);
      const body: Body = b.body({ shape: box(RAIL.width, RAIL.height, RAIL.length), kind: "kinematic", position: pose.at.clone(), quaternion: pose.q.clone(), friction: 0.95, restitution: 0.02, grabbable: false, name: `spoke-car-${i}` });
      const g = new Group();
      g.add(withOutline(new Mesh(paint(faceted(new BoxGeometry(RAIL.width, RAIL.height, RAIL.length, 1, 2, 2)), i === 0 ? "berry" : "lagoon", 0.06, (c) => (c.y > RAIL.height / 2 - 0.05 ? color("cream") : Math.abs(c.y) < 0.25 ? color("gold") : null)), b.kit.lit)));
      b.add(g);
      b.world.bind(body, g);
      return body;
    });

    const pip = pipCenter();
    b.zone(zone.sphere(pip, PIP.radius, { g: G, range: PIP.range, priority: 1, name: "spoke-pip" }));
    b.still(sphere(PIP.radius), pip, undefined, { name: "spoke-pip" });
    const pipMesh = withOutline(new Mesh(paint(faceted(rock(PIP.radius, 17.3, 1, 0.05, 1)), "crystal", 0.08, (c) => (c.dot(RAIL.normal) > 0.6 ? color("cream") : null)), b.kit.lit));
    pipMesh.position.copy(pip);
    const pipRing = halo("crystal", PIP.radius + PIP.range * 0.6, 0.3);
    pipRing.position.copy(pip);
    pipRing.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), RAIL.normal);
    b.add(pipMesh, pipRing);

    const ledge = ledgeSpot();
    const lq = frameQuaternion(ledge.up, tangent(STATION.angle + PIP.at));
    b.still(box(LEDGE.top * 2, 0.3, LEDGE.top * 2), lift(ledge, -0.15).at, lq);
    const cap = shaded(b.kit, new BoxGeometry(LEDGE.top * 2, 0.3, LEDGE.top * 2).translate(0, -0.15, 0), "gold-deep", 0.05);
    cap.position.copy(ledge.at);
    cap.quaternion.copy(lq);
    b.add(cap);
    const stem = LEDGE.height - 0.3;
    b.still(box(0.36, stem, 0.36), lift(ledge, -0.3 - stem / 2).at, lq);
    const stalk = shaded(b.kit, new CylinderGeometry(0.16, 0.26, stem, 6).translate(0, -0.3 - stem / 2, 0), "dusk", 0.05);
    stalk.position.copy(ledge.at);
    stalk.quaternion.copy(lq);
    b.add(stalk);
    const piece = b.piece("spoke", "Spoke", ledge);
    const token = new Mesh(faceted(new OctahedronGeometry(0.26, 0)), b.kit.glow(piece.finished ? "paper-dim" : "gold"));
    orient(token, ledge, 0.6);
    const spark = new Mesh(faceted(new IcosahedronGeometry(0.12, 0)), b.kit.glow("crystal"));
    b.add(token, spark);

    const at = new Vector3();
    const q = new Quaternion();
    let riding = -1;
    let jumps = b.character.jumps;
    const hop = createCarry(b.character);
    b.step(({ h, t }) => {
      cars.forEach((body, i) => {
        const pose = carPose(i, t, at, q);
        body.drive(pose.at, pose.q, h);
      });
      if (b.character.jumps !== jumps && riding >= 0) hop.start();
      jumps = b.character.jumps;
      hop.step();
      const ground = b.character.grounded ? b.character.ground?.body : null;
      riding = cars.findIndex((c) => c === ground);
      const touch = b.character.body.position.clone().addScaledVector(b.character.up, -b.character.ride * 0.4);
      if (!piece.finished && touch.distanceTo(lift(ledge, 0.6).at) < 1.1) piece.done();
    });
    b.frame((_dt, t) => {
      token.rotation.y = b.reduced ? 0 : t * 1.6;
      token.material = b.kit.glow(piece.finished ? "paper-dim" : "gold");
      const a = b.reduced ? 0 : t * 1.3;
      spark.position.copy(pip).addScaledVector(railDir(STATION.angle + PIP.at), Math.cos(a) * (PIP.radius + 0.5)).addScaledVector(tangent(STATION.angle + PIP.at), Math.sin(a) * (PIP.radius + 0.5));
      if (!b.reduced) pipRing.rotation.z = t * 0.4;
    });
    b.status(() => ({ spokeRiding: riding, spokeHop: hop.on, spokeCar: Number(cars[0].position.distanceTo(pip).toFixed(1)) }));
  },
};
