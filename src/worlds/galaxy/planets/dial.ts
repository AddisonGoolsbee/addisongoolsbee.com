import { AdditiveBlending, BoxGeometry, CylinderGeometry, DoubleSide, IcosahedronGeometry, LatheGeometry, Mesh, MeshBasicMaterial, OctahedronGeometry, Quaternion, SphereGeometry, Vector2, Vector3, type Material } from "three";
import { box, frameQuaternion, type Body } from "../../../engine/physics3d";
import { color, faceted, paint, withOutline } from "../../../engine/style";
import { Y, orient, shaded } from "../kit/art";
import { beside, facing, globe, lift, on, perpendicular, rotateDir } from "../kit/place";
import type { Planet } from "../kit/types";
import { DIAL, HOOP } from "../layout";

const C = DIAL.center;
const R = DIAL.radius;
export const POLE = facing(C, HOOP.center, -0.2).negate();
export const CURTAIN = { height: 6.5, corridor: 0.75 };
export const SUN = { axis: perpendicular(POLE), distance: 34, period: 40, calm: 64, size: 1.6 };
export type Polarity = "night" | "day";
export const MOATS = [
  { polar: 0.45, width: 0.22 },
  { polar: 1.2, width: 0.4 },
  { polar: 1.78, width: 0.2 },
];
const DEG = Math.PI / 180;
const REF = perpendicular(POLE, SUN.axis);
const ACROSS = POLE.clone().cross(REF).normalize();

export const polarDir = (polar: number, az: number) =>
  POLE.clone()
    .multiplyScalar(Math.cos(polar))
    .addScaledVector(REF, Math.sin(polar) * Math.cos(az * DEG))
    .addScaledVector(ACROSS, Math.sin(polar) * Math.sin(az * DEG))
    .normalize();

export const sunDir = (t: number, reduced: boolean, out = new Vector3()) => out.copy(POLE).applyAxisAngle(SUN.axis, (2 * Math.PI * t) / (reduced ? SUN.calm : SUN.period));

const polarOf = (d: Vector3) => Math.acos(Math.min(1, Math.max(-1, d.dot(POLE))));
export const inMoat = (d: Vector3) => MOATS.some((m) => Math.abs(polarOf(d) - m.polar) < m.width / 2);

export interface Plank {
  from: [number, number];
  to: [number, number];
  polarity: Polarity;
}

const across = (m: (typeof MOATS)[number], az: number, polarity: Polarity): Plank => ({ from: [m.polar + m.width / 2 + 0.05, az], to: [m.polar - m.width / 2 - 0.05, az], polarity });
export const CAUSEWAY: [number, number][] = [
  [1.45, -8],
  [1.32, 8],
  [1.2, -8],
  [1.08, 8],
  [0.95, -8],
];
export const PLANKS: Plank[] = [
  ...[30, 150, 270].map((az) => across(MOATS[2], az, "night")),
  ...CAUSEWAY.slice(1).map((to, i) => ({ from: CAUSEWAY[i], to, polarity: "night" as const })),
  ...[100, 220, 340].map((az) => across(MOATS[0], az, "day")),
];

export const plankMid = (p: Plank) => polarDir(p.from[0], p.from[1]).add(polarDir(p.to[0], p.to[1])).normalize();

export const solidAt = (p: Plank, sun: Vector3) => {
  const lit = plankMid(p).dot(sun);
  return p.polarity === "night" ? lit < -0.05 : lit > 0.12;
};

function curtain(polar: number) {
  return new LatheGeometry([new Vector2(Math.sin(polar) * R, Math.cos(polar) * R), new Vector2(Math.sin(polar) * (R + CURTAIN.height), Math.cos(polar) * (R + CURTAIN.height))], 48);
}

function band(polar: number, width: number) {
  const pts: Vector2[] = [];
  for (let i = 0; i <= 4; i++) {
    const a = polar - width / 2 + (i / 4) * width;
    pts.push(new Vector2(Math.sin(a) * (R + 0.03), Math.cos(a) * (R + 0.03)));
  }
  return new LatheGeometry(pts, 48);
}

export const dial: Planet = {
  id: "dial",
  name: "Dial",
  region: "open",
  center: C,
  size: R,
  build(b) {
    globe(b, { center: C, radius: R, tint: "go", floor: "seafoam", seed: 81.9, range: 12 });
    const arrive = POLE.clone().negate();
    b.arrival(b.spot("hoop", beside(C, R, arrive, 1.4)));
    b.bloom({ id: "dial-home", pad: on(C, R, rotateDir(arrive, SUN.axis, 0.32)), to: "wick:dial", tint: "seafoam" });
    b.spot("wick", beside(C, R, rotateDir(arrive, SUN.axis, 0.32), 1.4));
    b.checkpoint(on(C, R, polarDir(1.55, -8)));
    b.checkpoint(on(C, R, polarDir(0.78, 0)));
    const turn = new Quaternion().setFromUnitVectors(Y, POLE);
    for (const m of MOATS) {
      const mesh = new Mesh(band(m.polar, m.width), new MeshBasicMaterial({ color: color("abyss"), side: DoubleSide }));
      mesh.position.copy(C);
      mesh.quaternion.copy(turn);
      const veil = new Mesh(curtain(m.polar), new MeshBasicMaterial({ color: color("plum"), transparent: true, opacity: 0.16, side: DoubleSide, blending: AdditiveBlending, depthWrite: false }));
      veil.position.copy(C);
      veil.quaternion.copy(turn);
      b.add(mesh, veil);
    }

    const sun = new Mesh(faceted(new IcosahedronGeometry(SUN.size, 1)), b.kit.glow("gold"));
    b.add(sun);
    const night = new Mesh(new SphereGeometry(R + 0.08, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), new MeshBasicMaterial({ color: color("abyss"), transparent: true, opacity: 0.55, depthWrite: false }));
    night.position.copy(C);
    b.add(night);

    const planks = PLANKS.map((p) => {
      const d = plankMid(p);
      const a = polarDir(p.from[0], p.from[1]).multiplyScalar(R);
      const z = polarDir(p.to[0], p.to[1]).multiplyScalar(R);
      const along = z.clone().sub(a).projectOnPlane(d).normalize();
      const length = a.distanceTo(z) + (p.polarity === "day" ? 0 : 0.3);
      const at = C.clone().addScaledVector(d, R + 0.1);
      const q = frameQuaternion(d, along);
      const width = p.polarity === "day" ? 1.8 : 1.15;
      const geometry = p.polarity === "day" ? new CylinderGeometry(width / 2 + 0.2, width / 2, 0.2, 7).scale(1, 1, length / width) : new BoxGeometry(width, 0.2, length);
      const mat = new MeshBasicMaterial({ color: color(p.polarity === "day" ? "berry" : "crystal"), transparent: true, opacity: 0.15, blending: AdditiveBlending, depthWrite: false });
      const mesh = new Mesh(geometry, mat);
      mesh.position.copy(at);
      mesh.quaternion.copy(q);
      b.add(mesh);
      return { ...p, d, across: d.clone().cross(along).normalize(), along, length, width, at, q, geometry, mesh, mat: mat as Material & { opacity: number }, body: null as Body | null };
    });
    b.dispose(() => planks.forEach((x) => (x.mat.dispose(), x.geometry.dispose())));
    const bridged = (f: Vector3) => planks.some((x) => x.body && f.clone().multiplyScalar(R).sub(x.d.clone().multiplyScalar(R)).dot(x.along) ** 2 < (x.length / 2 + 0.2) ** 2 && Math.abs(f.dot(x.across)) * R < x.width / 2 + 0.35);
    b.hazard({
      kind: "void",
      at: C,
      radius: R + CURTAIN.height,
      hit: (feet) => {
        const f = feet.clone().sub(C).normalize();
        return feet.distanceTo(C) < R + CURTAIN.height && inMoat(f) && !bridged(f);
      },
      looks: () => "black trenches round the far pole under a violet veil",
    });

    const goal = on(C, R, POLE);
    const plate = shaded(b.kit, new CylinderGeometry(1.5, 1.7, 0.24, 12).translate(0, 0.08, 0), "paper", 0.04);
    orient(plate, goal);
    const gnomon = shaded(b.kit, new CylinderGeometry(0.05, 0.22, 2.6, 4).rotateZ(0.5).translate(0.6, 1.1, 0), "gold-deep", 0.04);
    orient(gnomon, goal);
    b.add(plate, gnomon);
    b.still(box(2.6, 0.32, 2.6), lift(goal, -0.04).at, frameQuaternion(POLE, perpendicular(POLE)));
    const marks = new BoxGeometry(0.06, 0.03, 0.4);
    b.dispose(() => marks.dispose());
    for (let i = 0; i < 12; i++) {
      const m = new Mesh(marks, b.kit.glow("dusk"));
      orient(m, goal, 0.21, (i / 12) * Math.PI * 2);
      m.translateZ(1.2);
      b.add(m);
    }
    const piece = b.piece("dial", "Dial", lift(goal, 0.2));
    const gem = new Mesh(faceted(new OctahedronGeometry(0.26, 0)), b.kit.glow(piece.finished ? "paper-dim" : "gold"));
    orient(gem, goal, 0.9);
    b.add(gem);
    const flowers = [polarDir(0.25, 30), polarDir(0.3, 200), polarDir(1.05, 100), polarDir(1.05, 280), polarDir(2.4, 0), polarDir(2.5, 180)].map((d) => {
      const f = withOutline(new Mesh(paint(faceted(new OctahedronGeometry(0.32, 0).scale(1, 0.4, 1)), "berry", 0.05), b.kit.lit));
      orient(f, on(C, R, d), 0.15);
      b.add(f);
      return { f, d };
    });

    const s = new Vector3();
    let solid = 0;
    b.step(({ t }) => {
      sunDir(t, b.reduced, s);
      solid = 0;
      for (const x of planks) {
        const on = solidAt(x, s);
        if (on) solid++;
        if (on && !x.body) x.body = b.still(box(x.width, 0.2, x.length), x.at, x.q, { name: `dial-${x.polarity}` });
        if (!on && x.body) {
          b.world.remove(x.body);
          x.body = null;
        }
      }
      const touch = b.character.body.position.clone().addScaledVector(b.character.up, -b.character.ride * 0.4);
      if (!piece.finished && touch.distanceTo(lift(goal, 0.9).at) < 1.1) piece.done();
    });
    b.frame((_dt, t) => {
      sunDir(t, b.reduced, s);
      sun.position.copy(C).addScaledVector(s, SUN.distance);
      night.quaternion.setFromUnitVectors(Y, s.clone().negate());
      for (const x of planks) {
        x.mat.opacity += ((x.body ? 0.85 : 0.12) - x.mat.opacity) * 0.25;
        if (x.polarity === "day") x.mesh.scale.y = x.body ? 1 : 0.4;
      }
      for (const { f, d } of flowers) f.scale.setScalar(0.4 + 0.8 * Math.max(0, d.dot(s)));
      gem.rotation.y = b.reduced ? 0 : t * 1.4;
      gem.material = b.kit.glow(piece.finished ? "paper-dim" : "gold");
    });
    b.status(() => ({ dialBridges: solid, dialNight: planks.filter((x) => x.polarity === "night" && x.body).length, dialDay: planks.filter((x) => x.polarity === "day" && x.body).length }));
  },
};
