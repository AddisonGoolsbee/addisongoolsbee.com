import { Vector3 } from "three";
import { orient, thistle } from "../kit/art";
import { beside, dir, facing, globe, mix, on, toward } from "../kit/place";
import type { Planet } from "../kit/types";
import { DIVOT, PEBBLES, PUFFBALL, SPRIG } from "../layout";

const RADII = [1.7, 1.4, 1.3, 1.25, 1.6];
const GAPS = [2.4, 3.0, 3.4, 4.4];
const RISE = [0.1, -0.25, 0.35, 0.5];
const TINTS: [string, string][] = [
  ["paper-dim", "moon"],
  ["seafoam", "go"],
  ["moon", "paper-dim"],
  ["plum", "plum-deep"],
  ["seafoam", "lagoon"],
];

export function pebbleCenters() {
  const out: Vector3[] = [PEBBLES.center.clone()];
  const ahead = toward(PEBBLES.center, PUFFBALL.center);
  const up = new Vector3(0, 1, 0);
  const side = ahead.clone().cross(up).normalize();
  for (let i = 0; i < GAPS.length; i++) {
    const d = RADII[i] + RADII[i + 1] + GAPS[i];
    const step = ahead.clone().addScaledVector(up, RISE[i]).addScaledVector(side, i % 2 ? 0.45 : -0.35).normalize();
    out.push(out[i].clone().addScaledVector(step, d));
  }
  return out;
}

export const pebbles: Planet = {
  id: "pebbles",
  name: "The Pebbles",
  region: "sprig",
  center: PEBBLES.center,
  size: 14,
  build(b) {
    const centers = pebbleCenters();
    centers.forEach((c, i) => globe(b, { center: c, radius: RADII[i], tint: TINTS[i][0], floor: TINTS[i][1], seed: 11 + i * 1.7, pull: 26, hold: 1, range: 3.5, detail: 1 }));
    const up = new Vector3(0, 1, 0);
    const back = facing(centers[0], SPRIG.center, 0.5);
    b.bloom({ id: "pebbles-home", pad: on(centers[0], RADII[0], back), to: "sprig:pebbles", tint: "seafoam" });
    b.arrival(b.spot("sprig", beside(centers[0], RADII[0], back, 1.5)));

    for (let i = 0; i < GAPS.length; i++) {
      const a = centers[i];
      const z = centers[i + 1];
      const mid = a.clone().lerp(z, (RADII[i] + GAPS[i] / 2) / a.distanceTo(z));
      const lift = dir(0, 1, 0).multiplyScalar(0.6 + GAPS[i] * 0.15);
      b.glint({ at: mid.add(lift), up: dir(0, 1, 0) });
    }

    const thorny = 3;
    const tc = centers[thorny];
    const toNext = toward(tc, centers[4]);
    const fromPrev = toward(tc, centers[2]);
    for (const d of [fromPrev, mix([up, 1], [fromPrev, 0.3]), mix([up, -1], [fromPrev, 0.3])]) {
      const s = on(tc, RADII[thorny], d);
      const m = thistle(b.kit, 0.9);
      orient(m, s);
      b.add(m);
      const at = s.at.clone();
      b.hazard({ kind: "thistle", at, radius: 1.2, hit: (feet) => feet.distanceTo(at) < 0.95 });
    }
    const safe = toNext.clone().cross(up).normalize();
    b.glint(on(tc, RADII[thorny], safe));

    const toDivot = facing(centers[2], DIVOT.center, 0.6);
    b.bloom({ id: "pebbles-divot", pad: on(centers[2], RADII[2], toDivot), to: "divot:pebbles", tint: "go" });
    b.spot("divot", beside(centers[2], RADII[2], toDivot, 1.2));

    const last = centers[4];
    const onDir = facing(last, PUFFBALL.center, 0.4);
    const goal = on(last, RADII[4], mix([up, 1], [onDir, -0.35]));
    b.beacon("pebbles", "The Pebbles", goal);
    b.bloom({ id: "pebbles-on", pad: on(last, RADII[4], onDir), to: "puffball:pebbles", tint: "plum" });
    b.spot("puffball", beside(last, RADII[4], onDir, 1.5));
  },
};
