import { Box3, Mesh, MeshBasicMaterial, OctahedronGeometry, Vector3 } from "three";
import { aimPlane, box, frameQuaternion, zone } from "../../../engine/physics3d";
import { color, rock } from "../../../engine/style";
import { halo, orient, shaded, slab, thistle } from "../kit/art";
import { G, beside, facing, globe, mix, on, perpendicular, rotateDir } from "../kit/place";
import type { Planet } from "../kit/types";
import { EWER, HUSH, TIDE } from "../layout";

const C = TIDE.center;
const R = TIDE.radius;
export const MOON_DIR = new Vector3(-1, 0, 0);
const SPAN = 19.5;
export const MOON = { center: C.clone().addScaledVector(MOON_DIR, SPAN), radius: 4.5 };
export const TIDE_PULL = { tide: [20, 2], moon: [2.5, 17], period: 14, calm: 20 };
const SHORE = C.x - R - (SPAN - R - MOON.radius) / 2;
const WIDE = 12;
const NEAR = new Box3(new Vector3(SHORE, C.y - WIDE, C.z - WIDE), new Vector3(C.x - 0.3, C.y + WIDE, C.z + WIDE));
const FAR = new Box3(new Vector3(MOON.center.x + 0.3, C.y - WIDE, C.z - WIDE), new Vector3(SHORE, C.y + WIDE, C.z + WIDE));
export const LANE = perpendicular(MOON_DIR);
export const THORNS = { polar: 0.95, slots: 16, size: 0.9, reach: 0.95 };
const LIFT = new Vector3(0, 1, 0);
export const SKERRY = { at: new Vector3(SHORE, C.y + 9.5, C.z), half: 3, thick: 0.6, gap: 4, reach: 2.8 };
export const skerryPull = (k: number, out = new Vector3()) => out.copy(LIFT).multiplyScalar((1 - 2 * k) * G);
export const SKERRY_SPOTS = {
  floor: { at: SKERRY.at.clone().addScaledVector(LIFT, -SKERRY.gap / 2), up: LIFT.clone() },
  lamp: { at: SKERRY.at.clone().addScaledVector(LIFT, SKERRY.gap / 2), up: LIFT.clone().negate() },
};
const HIGH_DIR = rotateDir(MOON_DIR, LANE, -0.75);
export const HIGH_GLINT = { at: C.clone().addScaledVector(HIGH_DIR, R + 5.5), up: HIGH_DIR.clone(), from: on(C, R, HIGH_DIR) };
export const thornDir = (slot: number) => {
  const a = (slot / THORNS.slots) * Math.PI * 2;
  const across = MOON_DIR.clone().cross(LANE);
  return MOON_DIR.clone()
    .multiplyScalar(Math.cos(THORNS.polar))
    .addScaledVector(LANE, Math.sin(THORNS.polar) * Math.cos(a))
    .addScaledVector(across, Math.sin(THORNS.polar) * Math.sin(a))
    .normalize();
};

const smooth = (a: number, z: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (z - a)));
  return k * k * (3 - 2 * k);
};

export function tideAt(t: number, reduced: boolean) {
  const u = (t / (reduced ? TIDE_PULL.calm : TIDE_PULL.period)) % 1;
  return smooth(0.2, 0.45, u) - smooth(0.7, 0.95, u);
}

export const tide: Planet = {
  id: "tide",
  name: "Tide",
  region: "locket",
  center: C,
  size: R,
  build(b) {
    globe(b, { center: C, radius: R, tint: "plum", floor: "berry", seed: 16.6 });
    const m = MOON.center;
    const mr = MOON.radius;
    globe(b, { center: m, radius: mr, tint: "moon", floor: "paper-dim", seed: 4.4, detail: 1 });
    const tideSea = b.zone(zone.sphere(C, R, { g: G, range: 10, priority: 1, region: NEAR, name: "tide-sea" }));
    const moonSea = b.zone(zone.sphere(m, mr, { g: G, range: 10, priority: 1, region: FAR, name: "tide-moon-sea" }));

    const homeDir = facing(C, EWER.center, 0.4);
    b.bloom({ id: "tide-home", pad: on(C, R, homeDir), to: "ewer:tide", tint: "lagoon" });
    b.arrival(b.spot("ewer", beside(C, R, homeDir, 1.9)));
    const onDir = facing(C, HUSH.center, 0.4);
    b.bloom({ id: "tide-on", pad: on(C, R, onDir), to: "hush:tide", tint: "portal" });
    b.spot("hush", beside(C, R, onDir, 1.8));

    const side = LANE;
    const half = SKERRY.gap / 2;
    const skerryZone = b.zone(
      zone.plane(skerryPull(0), new Box3(SKERRY.at.clone().add(new Vector3(-SKERRY.reach, -half - 0.05, -SKERRY.reach)), SKERRY.at.clone().add(new Vector3(SKERRY.reach, half + 0.05, SKERRY.reach))), { priority: 2, name: "tide-skerry" }),
    );
    for (const sign of [-1, 1]) {
      const at = SKERRY.at.clone().addScaledVector(LIFT, sign * (half + SKERRY.thick / 2));
      const q = frameQuaternion(LIFT.clone().multiplyScalar(-sign), MOON_DIR);
      b.still(box(SKERRY.half * 2, SKERRY.thick, SKERRY.half * 2), at, q, { name: "tide-skerry" });
      const m = slab(b.kit, SKERRY.half * 2, SKERRY.thick, SKERRY.half * 2, "plum", "crystal");
      m.position.copy(at);
      m.quaternion.copy(q);
      b.add(m);
    }
    b.beacon("tide", "Tide", SKERRY_SPOTS.lamp);
    for (let i = 1; i < THORNS.slots; i++) {
      const s = on(m, mr, thornDir(i));
      const patch = thistle(b.kit, THORNS.size);
      orient(patch, s);
      b.add(patch);
      b.hazard({ kind: "thistle", at: s.at, radius: THORNS.size, hit: (feet) => feet.distanceTo(s.at) < THORNS.reach });
    }
    b.glint({ at: C.clone().addScaledVector(MOON_DIR, (R + SPAN - mr) / 2), up: MOON_DIR.clone() });
    b.glint(on(C, R, rotateDir(MOON_DIR, side, 0.45)));
    b.glint(on(m, mr, side));
    b.glint(on(m, mr, mix([side, -1], [MOON_DIR, -0.5])));
    b.glint(on(m, mr, MOON_DIR));
    b.glint({ at: HIGH_GLINT.at, up: HIGH_GLINT.up });

    const pebble = rock(0.22, 2.2, 0, 0.3, 0.7);
    const stones = Array.from({ length: 9 }, (_, i) => {
      const d = rotateDir(rotateDir(MOON_DIR, side, 0.25 + (i % 3) * 0.3), MOON_DIR, i * 2.4);
      const mesh = shaded(b.kit, pebble.clone(), i % 2 ? "paper-dim" : "berry", 0.08);
      const base = on(C, R, d);
      orient(mesh, base, 0.1, i);
      b.add(mesh);
      return { mesh, base, w: Math.max(0, d.dot(MOON_DIR)) };
    });
    pebble.dispose();
    const ring = halo("crystal", mr + 0.6, 0);
    orient(ring, { at: m.clone().addScaledVector(MOON_DIR, -0.2), up: MOON_DIR });
    ring.rotateX(Math.PI / 2);
    b.add(ring);
    const motes = new MeshBasicMaterial({ color: color("crystal"), transparent: true, opacity: 0, depthWrite: false });
    const mote = new OctahedronGeometry(0.09, 0);
    const from = C.clone().addScaledVector(MOON_DIR, R + 0.2);
    const to = m.clone().addScaledVector(MOON_DIR, -mr - 0.2);
    const stream = Array.from({ length: 12 }, (_, i) => {
      const mesh = new Mesh(mote, motes);
      b.add(mesh);
      return { mesh, s: i / 12, off: rotateDir(side, MOON_DIR, i * 2.1).multiplyScalar(0.4 + (i % 4) * 0.25) };
    });

    let k = 0;
    const pull = new Vector3();
    b.step(({ t }) => {
      k = tideAt(t, b.reduced);
      tideSea.g = TIDE_PULL.tide[0] + (TIDE_PULL.tide[1] - TIDE_PULL.tide[0]) * k;
      moonSea.g = TIDE_PULL.moon[0] + (TIDE_PULL.moon[1] - TIDE_PULL.moon[0]) * k;
      aimPlane(skerryZone, skerryPull(k, pull));
    });
    const flow = new Vector3();
    b.frame((dt, t) => {
      const calm = b.reduced ? 0.3 : 1;
      stones.forEach((s, i) => {
        s.mesh.position.copy(s.base.at).addScaledVector(s.base.up, 0.1 + 1.4 * k * s.w * s.w + 0.08 * Math.sin(t * 2 + i) * calm);
        s.mesh.rotateY(dt * 0.6 * k * calm);
      });
      (ring.material as { opacity: number }).opacity = 0.15 + 0.6 * k;
      ring.scale.setScalar(1 + 0.25 * k);
      const dirn = k * 2 - 1;
      motes.opacity = 0.75 * Math.abs(dirn);
      for (const p of stream) {
        p.s = (((p.s + dt * 0.45 * dirn * calm) % 1) + 1) % 1;
        flow.lerpVectors(from, to, p.s).addScaledVector(p.off, Math.sin(Math.PI * p.s));
        p.mesh.position.copy(flow);
      }
    });
    b.status(() => ({ tide: Number(k.toFixed(2)) }));
  },
};
