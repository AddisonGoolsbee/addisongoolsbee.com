import { AdditiveBlending, CatmullRomCurve3, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, OctahedronGeometry, Quaternion, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 } from "three";
import { color, faceted, paint, withOutline } from "../../../engine/style";
import { perpendicular } from "./place";
import type { Kit } from "./art";

export type GlowerMode = "track" | "wind" | "lunge" | "recover" | "hop" | "hurt" | "daze" | "leave" | "gone";

export const GLOWER = {
  size: [2, 1.3, 2.2] as const,
  turn: [1.3, 1.6, 1.9],
  walk: 1.5,
  near: 2.2,
  reach: 3.1,
  cone: 0.6,
  wind: 0.6,
  lunge: 0.35,
  dash: 2.3,
  recover: 0.85,
  hop: 0.5,
  lift: 0.9,
  every: [Infinity, 4.6, 3.6],
  wave: 5.2,
  band: 0.42,
  hurt: 1.2,
  daze: 1.3,
  leave: 2.4,
  hits: 3,
  bite: 1.3,
  back: -0.15,
};

export interface GlowerOptions {
  center: Vector3;
  radius: number;
  home: Vector3;
  hits: number;
}

const slerpToward = (from: Vector3, to: Vector3, max: number) => {
  const angle = from.angleTo(to);
  if (angle < 1e-5) return;
  const axis = from.clone().cross(to);
  if (axis.lengthSq() < 1e-10) axis.copy(perpendicular(from));
  from.applyAxisAngle(axis.normalize(), Math.min(angle, max)).normalize();
};

export function createGlower(o: GlowerOptions) {
  const dir = o.home.clone().normalize();
  const heading = perpendicular(dir);
  const front = new Vector3();
  const turnQ = new Quaternion();
  const tp = new Vector3();
  let mode: GlowerMode = o.hits >= GLOWER.hits ? "gone" : "track";
  let hits = o.hits;
  let timer = 0;
  let hopIn = GLOWER.every[Math.min(hits, 2)];
  let wave = -1;
  let lift = 0;

  const phase = () => Math.min(hits, 2);
  const enter = (m: GlowerMode) => {
    mode = m;
    timer = 0;
  };
  const surface = (p: Vector3) => p.clone().sub(o.center).normalize();
  const bearing = (p: Vector3) => {
    tp.copy(surface(p)).projectOnPlane(dir);
    if (tp.lengthSq() < 1e-8) return 0;
    tp.normalize();
    return Math.atan2(heading.clone().cross(tp).dot(dir), heading.dot(tp));
  };
  const apart = (p: Vector3) => dir.angleTo(surface(p)) * o.radius;
  const keepTangent = () => heading.projectOnPlane(dir).normalize();

  const step = (h: number, feet: Vector3, here: boolean) => {
    timer += h;
    if (wave >= 0) {
      wave += GLOWER.wave * h;
      if (wave > Math.PI * o.radius) wave = -1;
    }
    if (mode === "gone") return;
    if (mode === "leave") {
      lift = 12 * (timer / GLOWER.leave) ** 2;
      if (timer >= GLOWER.leave) enter("gone");
      return;
    }
    const riding = feet.distanceTo(o.center) - o.radius > GLOWER.size[1] * 0.6 && apart(feet) < GLOWER.size[2] * 0.7;
    const sees = here && !riding;
    const b = sees ? bearing(feet) : 0;
    const d = sees ? apart(feet) : Infinity;
    if (mode === "track" || mode === "recover" || mode === "hurt") {
      if (sees) heading.applyAxisAngle(dir, Math.sign(b) * Math.min(Math.abs(b), GLOWER.turn[phase()] * h * (mode === "hurt" ? 0.3 : 1)));
      keepTangent();
    }
    if (mode === "track") {
      if (sees && Math.abs(b) < 0.5 && d > GLOWER.near) {
        const to = surface(feet);
        const before = dir.clone();
        slerpToward(dir, to, (GLOWER.walk * h) / o.radius);
        heading.applyQuaternion(turnQ.setFromUnitVectors(before, dir));
        keepTangent();
      }
      hopIn -= h;
      if (sees && Math.abs(b) < GLOWER.cone && d < GLOWER.reach) enter("wind");
      else if (sees && hopIn <= 0) enter("hop");
    } else if (mode === "wind") {
      if (timer >= GLOWER.wind) enter("lunge");
    } else if (mode === "lunge") {
      const before = dir.clone();
      dir.applyAxisAngle(dir.clone().cross(heading).normalize(), (GLOWER.dash / GLOWER.lunge / o.radius) * h).normalize();
      heading.applyQuaternion(turnQ.setFromUnitVectors(before, dir));
      keepTangent();
      if (timer >= GLOWER.lunge) enter("recover");
    } else if (mode === "recover") {
      if (timer >= GLOWER.recover) enter("track");
    } else if (mode === "hop") {
      lift = GLOWER.lift * Math.sin(Math.PI * Math.min(1, timer / GLOWER.hop));
      if (timer >= GLOWER.hop) {
        lift = 0;
        wave = 0;
        hopIn = GLOWER.every[phase()];
        enter("track");
      }
    } else if (mode === "daze") {
      if (timer >= GLOWER.daze) enter("track");
    } else if (mode === "hurt") {
      if (timer >= GLOWER.hurt) {
        hopIn = Math.min(hopIn, 1.5);
        enter("track");
      }
    }
  };

  const pose = (at: Vector3) => at.copy(o.center).addScaledVector(dir, o.radius + GLOWER.size[1] / 2 + lift);

  return {
    dir,
    heading,
    step,
    pose,
    get mode() {
      return mode;
    },
    get hits() {
      return hits;
    },
    get wave() {
      return wave;
    },
    get lift() {
      return lift;
    },
    get timer() {
      return timer;
    },
    bites(feet: Vector3) {
      if (mode !== "lunge") return false;
      front.copy(o.center).addScaledVector(dir, o.radius + 0.6).addScaledVector(heading, GLOWER.size[2] / 2 + 0.2);
      return feet.distanceTo(front) < GLOWER.bite;
    },
    swept(feet: Vector3) {
      if (wave < 0) return false;
      const high = feet.distanceTo(o.center) - o.radius;
      return high < 0.45 && Math.abs(apart(feet) - wave) < GLOWER.band && apart(feet) > 1.2;
    },
    pound(point: Vector3) {
      if (mode === "hurt" || mode === "leave" || mode === "gone") return "none" as const;
      const v = point.clone().sub(pose(new Vector3()));
      if (v.dot(heading) > GLOWER.back) {
        lift = 0;
        enter("daze");
        return "bonk" as const;
      }
      hits++;
      wave = -1;
      lift = 0;
      enter(hits >= GLOWER.hits ? "leave" : "hurt");
      return "hit" as const;
    },
    reset() {
      if (mode === "gone" || mode === "leave") return;
      dir.copy(o.home).normalize();
      heading.copy(perpendicular(dir));
      wave = -1;
      lift = 0;
      hopIn = GLOWER.every[phase()];
      enter("track");
    },
    revive() {
      hits = 0;
      dir.copy(o.home).normalize();
      heading.copy(perpendicular(dir));
      wave = -1;
      lift = 0;
      hopIn = GLOWER.every[0];
      enter("track");
    },
  };
}

const SEAM = -GLOWER.back;

export const hide = (x: number, z: number) => {
  const [w, hgt, d] = GLOWER.size;
  return -hgt / 2 + hgt * 1.05 * Math.sqrt(Math.max(0, 1 - (x / (w / 2)) ** 2 - (z / (d / 2)) ** 2));
};

const along = (pts: [number, number][], up = 0.035) => new CatmullRomCurve3(pts.map(([x, z]) => new Vector3(x, hide(x, z) + up, z)));

const CRACKS: [number, number][][] = [
  [[0.05, -SEAM - 0.02], [-0.12, -0.42], [0.08, -0.62], [-0.05, -0.85]],
  [[-0.45, -SEAM - 0.05], [-0.38, -0.4], [-0.58, -0.55], [-0.5, -0.78]],
  [[0.48, -SEAM - 0.05], [0.36, -0.36], [0.55, -0.58], [0.4, -0.8]],
];

export function glowerMesh(kit: Kit) {
  const [w, hgt, d] = GLOWER.size;
  const g = new Group();
  const turn = new Group();
  turn.rotation.y = Math.PI;
  const body = withOutline(new Mesh(paint(faceted(new SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.62).scale(w / 2, hgt * 1.05, d / 2).translate(0, -hgt / 2, 0)), "plum", 0.08, (c) => (c.z < -SEAM && c.y > -0.15 ? color("berry") : (Math.round(c.x * 3) + Math.round(c.z * 3)) % 4 === 0 ? color("lagoon") : null)), kit.lit));
  const belly = withOutline(new Mesh(paint(faceted(new CylinderGeometry(w / 2 * 0.98, w / 2 * 0.85, 0.3, 10).scale(1, 1, d / w)), "dusk", 0.06), kit.lit));
  belly.position.y = -hgt / 2 + 0.1;
  const eyeWhite = withOutline(new Mesh(paint(faceted(new IcosahedronGeometry(0.42, 1)), "cream", 0.03), kit.lit));
  eyeWhite.position.set(0, 0.05, d / 2 - 0.12);
  const iris = new Mesh(faceted(new IcosahedronGeometry(0.22, 1)), new MeshBasicMaterial({ color: color("gold") }));
  iris.position.set(0, 0.05, d / 2 + 0.18);
  const pupil = new Mesh(faceted(new IcosahedronGeometry(0.1, 0)), new MeshBasicMaterial({ color: color("abyss") }));
  pupil.position.set(0, 0.05, d / 2 + 0.36);
  const horns = new Group();
  for (let i = 0; i < 5; i++) {
    const a = -0.9 + (i / 4) * 1.8;
    const horn = withOutline(new Mesh(paint(faceted(new ConeGeometry(0.13, 0.55 + (i % 2) * 0.25, 4).translate(0, 0.3, 0)), "crystal", 0.1), kit.lit));
    horn.position.set(Math.sin(a) * 0.55, hgt / 2 - 0.05, 0.2 + Math.cos(a) * 0.35);
    horn.rotation.set(0.35, 0, -a * 0.5);
    horns.add(horn);
  }
  const legs = new Group();
  for (const [x, z] of [[-0.7, 0.6], [0.7, 0.6], [-0.7, -0.6], [0.7, -0.6]]) {
    const leg = withOutline(new Mesh(paint(faceted(new CylinderGeometry(0.17, 0.24, 0.45, 5).translate(0, -0.22, 0)), "dusk", 0.06), kit.lit));
    leg.position.set(x, -hgt / 2 + 0.1, z);
    legs.add(leg);
  }
  const gill = new Group();
  const slat = new TorusGeometry(0.38, 0.06, 3, 10, Math.PI);
  for (let i = 0; i < 3; i++) {
    const m = new Mesh(slat, kit.glow("gold"));
    m.position.set(0, hgt / 2 - 0.25 - i * 0.12, -d / 2 + 0.35 + i * 0.12);
    m.rotation.set(-0.9, 0, 0);
    m.scale.setScalar(1 - i * 0.18);
    gill.add(m);
  }
  const seamMat = new MeshBasicMaterial({ color: color("gold") });
  const seam = new Mesh(new TubeGeometry(along(Array.from({ length: 9 }, (_, i): [number, number] => [-0.85 + (i / 8) * 1.7, -SEAM])), 24, 0.05, 4), seamMat);
  const crackMat = new MeshBasicMaterial({ color: color("cream") });
  const cracks = CRACKS.map((pts) => {
    const m = new Mesh(new TubeGeometry(along(pts, 0.04), 12, 0.035, 3), crackMat);
    m.visible = false;
    return m;
  });
  const spark = new Mesh(faceted(new OctahedronGeometry(0.5, 0)), new MeshBasicMaterial({ color: color("cream"), transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false }));
  spark.position.set(0, hgt / 2 + 0.25, d / 2 - 0.2);
  turn.add(body, belly, eyeWhite, iris, pupil, horns, legs, gill, seam, ...cracks, spark);
  g.add(turn);
  return { group: g, turn, iris, pupil, gill, horns, eye: eyeWhite, seam: seamMat, cracks, spark };
}
