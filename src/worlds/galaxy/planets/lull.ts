import { Box3, CapsuleGeometry, CylinderGeometry, Group, Mesh, TorusGeometry, Vector3 } from "three";
import { capsule, zone } from "../../../engine/physics3d";
import { color, paint } from "../../../engine/style";
import { pocket } from "../../../pocket";
import { registerGalaxy } from "../../../pocket/galaxy";
import { Y, halo, shaded, type Kit } from "../kit/art";
import { moonlet } from "../kit/d-forms";
import { G, beside, dir, facing, globe, mix, on, vec } from "../kit/place";
import type { Planet, Spot } from "../kit/types";
import { LULL, WICK } from "../layout";

const C = LULL.center;
const R = LULL.radius;
const BASE = C.clone().addScaledVector(Y, R);

export const SPIRE = { radius: 1.1, height: 10, foot: 1.5, low: 4.5, reach: 3.6, grab: 2, dome: 4.6 };
export const BELL = { gap: 4.4, radius: 1.6, range: 1.4 };
export const RINGS = { count: 3, every: 3, speed: 1.5, top: 10.4, tube: 0.2, gap: 1.25, spin: 0.35 };
export const HOME = facing(C, WICK.center, 0.3);

const flat = HOME.clone().projectOnPlane(Y).normalize();
const azimuthOf = (d: Vector3) => Math.atan2(d.z, d.x);
export const HOME_AZ = azimuthOf(flat);
export const BELL_CENTER = BASE.clone().addScaledVector(Y, SPIRE.height + SPIRE.radius + BELL.gap + BELL.range + BELL.radius);

export const wallSpot = (h: number, az: number): Spot => {
  const up = vec(Math.cos(az), 0, Math.sin(az));
  return { at: BASE.clone().addScaledVector(Y, h).addScaledVector(up, SPIRE.radius), up };
};
export const domeSpot = (tilt: number, az: number): Spot => {
  const up = vec(Math.cos(az) * Math.sin(tilt), Math.cos(tilt), Math.sin(az) * Math.sin(tilt));
  return { at: BASE.clone().addScaledVector(Y, SPIRE.height).addScaledVector(up, SPIRE.radius), up };
};

export function ringAt(i: number, t: number) {
  const age = (t + i * RINGS.every) % (RINGS.count * RINGS.every);
  const h = RINGS.top - age * RINGS.speed;
  const gap = i * 2.1 + (i % 2 ? -1 : 1) * RINGS.spin * t;
  return { h, gap, live: h > SPIRE.foot - 0.2 };
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function ringHits(t: number, feet: Vector3) {
  const local = feet.clone().sub(BASE);
  const radial = Math.hypot(local.x, local.z);
  if (radial > SPIRE.radius + 0.5) return false;
  const az = Math.atan2(local.z, local.x);
  for (let i = 0; i < RINGS.count; i++) {
    const r = ringAt(i, t);
    if (!r.live || Math.abs(local.y - r.h) > RINGS.tube + 0.3) continue;
    if (Math.abs(wrap(az - r.gap)) < RINGS.gap / 2 - 0.25) continue;
    return true;
  }
  return false;
}

function hum(kit: Kit) {
  const g = new Group();
  g.add(shaded(kit, new CylinderGeometry(0.2, 0.2, 0.05, 9).translate(0, 0.03, 0), "plum", 0.05, false));
  g.add(shaded(kit, new CylinderGeometry(0.08, 0.08, 0.07, 6).translate(0, 0.07, 0), "crystal", 0.05, false));
  return g;
}

const slice = (y0: number, y1: number, side: number) =>
  new Box3(vec(BASE.x - side, BASE.y + y0, BASE.z - side), vec(BASE.x + side, BASE.y + y1, BASE.z + side));

export const lull: Planet = {
  id: "lull",
  name: "Lull",
  region: "hidden",
  center: C,
  size: R,
  build(b) {
    registerGalaxy(pocket);
    const { radius: s, height: h } = SPIRE;
    globe(b, { center: C, radius: R, tint: "plum", floor: "dusk", seed: 22.7, range: 8 });
    b.bloom({ id: "lull-home", pad: on(C, R, HOME), to: "wick:lull", tint: "lagoon" });
    b.arrival(b.spot("wick", beside(C, R, HOME, 1.8)));
    b.find("galaxy-hum", "Kept hum", hum(b.kit), on(C, R, mix([HOME, -0.3], [dir(0, -1, 0), 1])));

    b.still(capsule(s, h + 2 * s), BASE.clone().addScaledVector(Y, h / 2));
    const from = BASE.clone().addScaledVector(Y, -s);
    const to = BASE.clone().addScaledVector(Y, h + s);
    const wall = (o: { range: number; region: Box3 }) => b.zone(zone.cylinder(from, to, s, { g: G, round: s, priority: 1, name: "lull", ...o }));
    wall({ range: SPIRE.reach, region: slice(SPIRE.foot, SPIRE.low, s + SPIRE.grab) });
    wall({ range: SPIRE.reach, region: slice(SPIRE.low, h, s + SPIRE.reach + 0.5) });
    b.zone(zone.sphere(BASE.clone().addScaledVector(Y, h), s, { g: G, range: SPIRE.dome, priority: 1, name: "lull", region: slice(h, h + s + SPIRE.dome + 1, s + SPIRE.dome + 1) }));

    const spire = new Mesh(
      paint(new CapsuleGeometry(s, h, 4, 12).translate(0, h / 2, 0), "plum-deep", 0.05, (p) => {
        if (p.y > h + 0.2) return color("cream");
        return Math.sin(Math.atan2(p.z, p.x) + p.y * 1.1) > 0.72 ? color("crystal") : null;
      }),
      b.kit.lit,
    );
    spire.position.copy(BASE);
    b.add(spire);
    const band = halo("crystal", s + 0.06, 0.6);
    band.rotation.x = Math.PI / 2;
    band.position.copy(BASE).addScaledVector(Y, SPIRE.foot);
    b.add(band);

    moonlet(b, { center: BELL_CENTER, radius: BELL.radius, range: BELL.range, priority: 2, tint: "crystal", floor: "cream", seed: 23.9 });
    b.beacon("lull", "Lull", on(BELL_CENTER, BELL.radius, Y));

    b.glint(wallSpot(2.8, HOME_AZ));
    b.glint(wallSpot(7.2, HOME_AZ + Math.PI));
    b.glint(on(BELL_CENTER, BELL.radius, dir(0.25, -1, 0.1)));
    b.checkpoint(on(C, R, mix([Y, 1], [flat, 0.62])));
    b.checkpoint(domeSpot(0.3, HOME_AZ + Math.PI / 2));

    const rings = Array.from({ length: RINGS.count }, () => {
      const m = new Mesh(new TorusGeometry(s + 0.22, RINGS.tube, 5, 26, Math.PI * 2 - RINGS.gap).rotateX(Math.PI / 2), b.kit.glow("crystal"));
      b.add(m);
      return m;
    });
    let now = 0;
    b.step(({ t }) => (now = t));
    b.hazard({ id: "lull:ring", kind: "ring", at: BASE.clone().addScaledVector(Y, h / 2), radius: h / 2 + s, hit: (feet) => ringHits(now, feet), looks: () => "humming crystal rings sliding down the spire" });

    const halos = [0, 1, 2].map((i) => {
      const ring = halo("crystal", R + 0.9 + i * 0.55, 0.3 - i * 0.08);
      ring.rotation.x = Math.PI / 2;
      ring.position.copy(C);
      b.add(ring);
      return ring;
    });
    b.frame((_dt, t) => {
      rings.forEach((m, i) => {
        const r = ringAt(i, t);
        m.visible = r.live;
        m.position.copy(BASE).addScaledVector(Y, r.h);
        m.rotation.y = -RINGS.gap / 2 - r.gap;
      });
      halos.forEach((ring, i) => ring.scale.setScalar(1 + (b.reduced ? 0 : 0.04 * Math.sin(t * 0.8 - i * 0.9))));
    });
  },
};
