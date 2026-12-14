import { CylinderGeometry, Quaternion, Vector3 } from "three";
import { capsule, zone } from "../../../engine/physics3d";
import { orient, shaded, thistle } from "../kit/art";
import { G, beside, dir, facing, globe, mix, on, toward } from "../kit/place";
import type { Planet } from "../kit/types";
import { DIVOT, PEBBLES, PUFFBALL, SPRIG } from "../layout";

export const RADII = [2.4, 2.0, 1.8, 1.9, 2.3];
const GAPS = [2.6, 3.2, 3.4, 7.6];
const TURN = [0.1, 0.4, 0.8, 1.2];
const RISE = [0.15, -0.1, 0.3, 0.4];
const RANGES = [3.6, 3.6, 6, 3.6, 3.6];
const THORNS: [number, number, number][] = [
  [0.2, 0.1, -0.95],
  [-0.45, -0.35, -0.82],
  [-0.85, 0.5, 0],
];
export const LOG = { radius: 0.75, range: 2.6, thorns: [-0.55, 0, 0.55] };
const TINTS: [string, string][] = [
  ["paper-dim", "moon"],
  ["seafoam", "go"],
  ["moon", "paper-dim"],
  ["plum", "plum-deep"],
  ["seafoam", "lagoon"],
];

export function pebbleCenters() {
  const out: Vector3[] = [PEBBLES.center.clone()];
  const up = new Vector3(0, 1, 0);
  const ahead = toward(PEBBLES.center, PUFFBALL.center).projectOnPlane(up).normalize();
  for (let i = 0; i < GAPS.length; i++) {
    const d = RADII[i] + RADII[i + 1] + GAPS[i];
    const step = ahead.clone().applyAxisAngle(up, TURN[i]).addScaledVector(up, RISE[i]).normalize();
    out.push(out[i].clone().addScaledVector(step, d));
  }
  return out;
}

export function logEnds() {
  const cs = pebbleCenters();
  const axis = toward(cs[3], cs[4]);
  return { from: cs[3].clone().addScaledVector(axis, RADII[3] - 0.5), to: cs[4].clone().addScaledVector(axis, -(RADII[4] - 0.5)), axis };
}

export const logTop = (axis: Vector3) => new Vector3(0, 1, 0).projectOnPlane(axis).normalize();

export const pebbles: Planet = {
  id: "pebbles",
  name: "The Pebbles",
  region: "sprig",
  center: PEBBLES.center,
  size: 18,
  build(b) {
    const centers = pebbleCenters();
    centers.forEach((c, i) => globe(b, { center: c, radius: RADII[i], tint: TINTS[i][0], floor: TINTS[i][1], seed: 11 + i * 1.7, range: RANGES[i], detail: 1 }));
    const up = new Vector3(0, 1, 0);
    const back = facing(centers[0], SPRIG.center, 0.5);
    b.bloom({ id: "pebbles-home", pad: on(centers[0], RADII[0], back), to: "sprig:pebbles", tint: "seafoam" });
    b.arrival(b.spot("sprig", beside(centers[0], RADII[0], back, 1.6)));

    for (let i = 0; i < 3; i++) {
      const a = centers[i];
      const z = centers[i + 1];
      const mid = a.clone().lerp(z, (RADII[i] + GAPS[i] / 2) / a.distanceTo(z));
      b.glint({ at: mid.add(dir(0, 1, 0).multiplyScalar(0.6 + GAPS[i] * 0.15)), up: dir(0, 1, 0) });
    }

    const thorny = 2;
    const tc = centers[thorny];
    const ahead = toward(centers[1], tc).projectOnPlane(up).normalize();
    const side = ahead.clone().cross(up);
    const safe = toward(tc, centers[3]).cross(up).normalize();
    for (const [u, f, l] of THORNS) {
      const d = mix([up, u], [ahead, f], [side, l]);
      const s = on(tc, RADII[thorny], d);
      const m = thistle(b.kit, 0.85);
      orient(m, s);
      b.add(m);
      const at = s.at.clone();
      b.hazard({ kind: "thistle", at, radius: 0.95, hit: (feet) => feet.distanceTo(at) < 0.75 });
    }
    b.glint(on(tc, RADII[thorny], safe));
    const toDivot = facing(tc, DIVOT.center, 0.6);
    b.bloom({ id: "pebbles-divot", pad: on(tc, RADII[thorny], toDivot), to: "divot:pebbles", tint: "go" });
    b.spot("divot", beside(tc, RADII[thorny], toDivot, 1.2));

    const log = logEnds();
    const top = logTop(log.axis);
    b.checkpoint(on(centers[3], RADII[3], mix([up, 1], [log.axis, -0.5])));
    b.zone(zone.cylinder(log.from, log.to, LOG.radius, { g: G, round: LOG.radius, range: LOG.range, name: "pebbles" }));
    const length = log.from.distanceTo(log.to);
    const mid = log.from.clone().lerp(log.to, 0.5);
    const q = new Quaternion().setFromUnitVectors(up, log.axis);
    b.still(capsule(LOG.radius, length), mid, q);
    const bark = shaded(b.kit, new CylinderGeometry(LOG.radius, LOG.radius, length + 0.4, 9, 3), "#b07a45", 0.09);
    bark.position.copy(mid);
    bark.quaternion.copy(q);
    b.add(bark);
    const span = (k: number) => mid.clone().addScaledVector(log.axis, k * length * 0.5);
    for (const k of LOG.thorns)
      for (const a of [-0.4, 0.4]) {
        const d = top.clone().applyAxisAngle(log.axis, a);
        const s = { at: span(k).addScaledVector(d, LOG.radius), up: d };
        const m = thistle(b.kit, 0.55);
        orient(m, s);
        b.add(m);
        const at = s.at.clone();
        b.hazard({ kind: "thistle", at, radius: 0.6, hit: (feet) => feet.distanceTo(at) < 0.5 });
      }
    b.glint({ at: span(0).addScaledVector(top, -LOG.radius), up: top.clone().negate() });

    const last = centers[4];
    const onDir = facing(last, PUFFBALL.center, 0.4);
    const goal = on(last, RADII[4], mix([up, 1], [onDir, -0.35], [log.axis, 0.3]));
    b.beacon("pebbles", "The Pebbles", goal);
    b.bloom({ id: "pebbles-on", pad: on(last, RADII[4], onDir), to: "puffball:pebbles", tint: "plum" });
    b.spot("puffball", beside(last, RADII[4], onDir, 1.5));
  },
};
