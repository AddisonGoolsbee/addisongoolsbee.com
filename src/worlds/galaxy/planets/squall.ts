import { BoxGeometry, Group, IcosahedronGeometry, Mesh, OctahedronGeometry, Quaternion, Vector3 } from "three";
import { box, frameQuaternion, sphere, zone, type Body } from "../../../engine/physics3d";
import { color, faceted, paint } from "../../../engine/style";
import { ball, halo, orient, shaded } from "../kit/art";
import { G, dir, lift, on, perpendicular, toward } from "../kit/place";
import type { Planet, Spot } from "../kit/types";
import { PUFFBALL, SQUALL, WICK } from "../layout";

const C = SQUALL.center;
const R = SQUALL.radius;
const HOST = toward(SQUALL.center, PUFFBALL.center);
export const STORM = { normal: perpendicular(HOST, dir(1, 0, 0)), islands: 4, low: 1.6, high: 8.5, window: 0.55, speed: (2 * Math.PI) / 44, size: 2.4, thick: 0.5, eye: 1.1, gap: 2.4, pier: 3.4, off: 3.3 };
const U = HOST.clone().negate();
const V = STORM.normal.clone().cross(U).normalize();

export const ringDir = (a: number, out = new Vector3()) => out.copy(U).multiplyScalar(Math.cos(a)).addScaledVector(V, Math.sin(a)).normalize();
const tangent = (a: number) => ringDir(a + Math.PI / 2);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export const liftOf = (a: number) => {
  const d = Math.abs(wrap(a)) / STORM.window;
  return d >= 1 ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * d);
};

export function islandPose(i: number, t: number, at = new Vector3(), q = new Quaternion()) {
  const a = Math.PI + STORM.speed * t + (i * 2 * Math.PI) / STORM.islands;
  const up = ringDir(a);
  const h = STORM.low + (STORM.high - STORM.low) * liftOf(a);
  at.copy(C).addScaledVector(up, R + h);
  return { at, q: frameQuaternion(up, tangent(a), q), lift: liftOf(a) };
}

export const EYE = C.clone().addScaledVector(ringDir(0), R + STORM.high + STORM.thick / 2 + STORM.gap + STORM.eye);
const PIER_UP = ringDir(Math.PI).applyAxisAngle(tangent(Math.PI), STORM.off / (R + STORM.low)).normalize();
export const PIER: Spot = { at: C.clone().addScaledVector(PIER_UP, R + STORM.low + STORM.thick / 2), up: PIER_UP };
const across = (s: Spot, metres: number): Spot => ({ at: s.at.clone().addScaledVector(tangent(Math.PI), metres), up: s.up.clone() });

export const squall: Planet = {
  id: "squall",
  name: "Squall",
  region: "open",
  center: C,
  size: R,
  build(b) {
    b.zone(zone.sphere(C, R, { g: G, range: 11, name: "squall" }));
    b.still(sphere(R), C);
    const cloud = ball(b.kit, C, R, "paper", "moon", 91.7, 1);
    b.add(cloud);
    b.hazard({ kind: "sink", at: C, radius: R, hit: (feet) => feet.distanceTo(C) < R + 0.2, looks: () => "a churning sea of cloud" });

    b.still(box(STORM.pier, STORM.thick, STORM.pier), lift(PIER, -STORM.thick / 2).at, frameQuaternion(PIER.up, tangent(Math.PI)));
    const pier = shaded(b.kit, new BoxGeometry(STORM.pier, STORM.thick, STORM.pier).translate(0, -STORM.thick / 2, 0), "dusk", 0.06);
    orient(pier, PIER);
    pier.quaternion.copy(frameQuaternion(PIER.up, tangent(Math.PI)));
    b.add(pier);
    b.arrival(b.spot("puffball", across(PIER, -1.1)));
    b.bloom({ id: "squall-back", pad: across(PIER, 1.1), to: "puffball:squall", tint: "plum" });
    b.spot("wick", { at: PIER.at.clone().addScaledVector(STORM.normal, 1.2), up: PIER.up.clone() });

    const slab = new BoxGeometry(STORM.size, STORM.thick, STORM.size, 2, 1, 2);
    const islands = Array.from({ length: STORM.islands }, (_, i) => {
      const pose = islandPose(i, 0);
      const body: Body = b.body({ shape: box(STORM.size, STORM.thick, STORM.size), kind: "kinematic", position: pose.at.clone(), quaternion: pose.q.clone(), friction: 0.95, restitution: 0.02, grabbable: false, name: `squall-isle-${i}` });
      const g = new Group();
      g.add(shaded(b.kit, paint(faceted(slab.clone()), "seafoam", 0.08, (c) => (c.y > 0 ? color("go") : null)), "seafoam", 0.05));
      b.add(g);
      b.world.bind(body, g);
      return body;
    });
    b.dispose(() => slab.dispose());

    b.zone(zone.sphere(EYE, STORM.eye, { g: G, range: 3.5, name: "squall-eye" }));
    b.still(sphere(STORM.eye), EYE);
    const eye = new Mesh(faceted(new IcosahedronGeometry(STORM.eye, 1)), b.kit.lit);
    eye.position.copy(EYE);
    b.add(eye);
    const ring = halo("crystal", STORM.eye + 1.6, 0.25);
    ring.position.copy(EYE);
    b.add(ring);
    const goal = on(EYE, STORM.eye, ringDir(0));
    b.bloom({ id: "squall-home", pad: on(EYE, STORM.eye, toward(EYE, WICK.center)), to: "wick:squall", tint: "lagoon" });
    const piece = b.piece("squall", "Squall", goal);
    const gem = new Mesh(faceted(new OctahedronGeometry(0.24, 0)), b.kit.glow(piece.finished ? "paper-dim" : "gold"));
    orient(gem, goal, 0.6);
    b.add(gem);

    const at = new Vector3();
    const q = new Quaternion();
    let high = 0;
    b.step(({ h, t }) => {
      high = 0;
      islands.forEach((body, i) => {
        const pose = islandPose(i, t, at, q);
        if (pose.lift > 0.9) high = i + 1;
        body.drive(pose.at, pose.q, h);
      });
      const touch = b.character.body.position.clone().addScaledVector(b.character.up, -b.character.ride * 0.4);
      if (!piece.finished && touch.distanceTo(EYE) < STORM.eye + 1.1) piece.done();
    });
    b.frame((_dt, t) => {
      gem.rotation.y = b.reduced ? 0 : t * 1.5;
      gem.material = b.kit.glow(piece.finished ? "paper-dim" : "gold");
      if (!b.reduced) ring.rotation.z = t * 0.6;
    });
    b.status(() => ({ squallHigh: high }));
  },
};
