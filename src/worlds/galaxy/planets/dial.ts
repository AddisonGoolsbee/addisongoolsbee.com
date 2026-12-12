import { AdditiveBlending, BoxGeometry, DoubleSide, IcosahedronGeometry, LatheGeometry, Mesh, MeshBasicMaterial, OctahedronGeometry, Quaternion, SphereGeometry, Vector2, Vector3, type Material } from "three";
import { box, frameQuaternion, type Body } from "../../../engine/physics3d";
import { color, faceted } from "../../../engine/style";
import { Y, orient, shaded } from "../kit/art";
import { beside, facing, globe, lift, on, perpendicular, rotateDir } from "../kit/place";
import type { Planet } from "../kit/types";
import { DIAL, HOOP } from "../layout";

const C = DIAL.center;
const R = DIAL.radius;
export const POLE = facing(C, HOOP.center, -0.2).negate();
export const CURTAIN = { height: 6.5, corridor: 0.75 };
export const SUN = { axis: perpendicular(POLE), distance: 26, period: 40, calm: 64, size: 1.3 };
export const MOATS = [
  { polar: 0.75, width: 0.3, at: [0, 120, 240] },
  { polar: 1.5, width: 0.3, at: [60, 180, 300] },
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

export const inMoat = (d: Vector3) => MOATS.some((m) => Math.abs(Math.acos(Math.min(1, Math.max(-1, d.dot(POLE)))) - m.polar) < m.width / 2);

function curtain(polar: number) {
  return new LatheGeometry([new Vector2(Math.sin(polar) * R, Math.cos(polar) * R), new Vector2(Math.sin(polar) * (R + CURTAIN.height), Math.cos(polar) * (R + CURTAIN.height))], 36);
}

function band(polar: number, width: number) {
  const pts: Vector2[] = [];
  for (let i = 0; i <= 4; i++) {
    const a = polar - width / 2 + (i / 4) * width;
    pts.push(new Vector2(Math.sin(a) * (R + 0.03), Math.cos(a) * (R + 0.03)));
  }
  return new LatheGeometry(pts, 36);
}

export const dial: Planet = {
  id: "dial",
  name: "Dial",
  region: "open",
  center: C,
  size: R,
  build(b) {
    globe(b, { center: C, radius: R, tint: "go", floor: "seafoam", seed: 81.9, hold: 10, range: 16 });
    const arrive = POLE.clone().negate();
    b.arrival(b.spot("hoop", beside(C, R, arrive, 1.4)));
    b.bloom({ id: "dial-home", pad: on(C, R, rotateDir(arrive, SUN.axis, 0.32)), to: "wick:dial", tint: "seafoam" });
    b.spot("wick", beside(C, R, rotateDir(arrive, SUN.axis, 0.32), 1.4));
    b.checkpoint(on(C, R, polarDir((MOATS[0].polar + MOATS[1].polar) / 2, 150)));
    const turn = new Quaternion().setFromUnitVectors(Y, POLE);
    for (const m of MOATS) {
      const mesh = new Mesh(band(m.polar, m.width), new MeshBasicMaterial({ color: color("abyss"), side: DoubleSide }));
      mesh.position.copy(C);
      mesh.quaternion.copy(turn);
      const veil = new Mesh(curtain(m.polar), new MeshBasicMaterial({ color: color("plum"), transparent: true, opacity: 0.2, side: DoubleSide, blending: AdditiveBlending, depthWrite: false }));
      veil.position.copy(C);
      veil.quaternion.copy(turn);
      b.add(mesh, veil);
    }

    const sun = new Mesh(faceted(new IcosahedronGeometry(SUN.size, 1)), b.kit.glow("gold"));
    b.add(sun);
    const night = new Mesh(new SphereGeometry(R + 0.08, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new MeshBasicMaterial({ color: color("abyss"), transparent: true, opacity: 0.55, depthWrite: false }));
    night.position.copy(C);
    b.add(night);

    const plank = new BoxGeometry(1.2, 0.2, (MOATS[0].width + 0.2) * R);
    b.dispose(() => plank.dispose());
    const bridges = MOATS.flatMap((m) =>
      m.at.map((az) => {
        const d = polarDir(m.polar, az);
        const along = polarDir(m.polar + 0.1, az).sub(polarDir(m.polar - 0.1, az)).normalize();
        const at = C.clone().addScaledVector(d, R + 0.1);
        const q = frameQuaternion(d, along);
        const mat = new MeshBasicMaterial({ color: color("crystal"), transparent: true, opacity: 0.15, blending: AdditiveBlending, depthWrite: false });
        const mesh = new Mesh(plank, mat);
        mesh.position.copy(at);
        mesh.quaternion.copy(q);
        b.add(mesh);
        return { d, across: d.clone().cross(along).normalize(), at, q, mat: mat as Material & { opacity: number }, body: null as Body | null };
      }),
    );
    const bridged = (f: Vector3) => bridges.some((x) => x.body && f.dot(x.d) > 0.95 && Math.abs(f.dot(x.across)) * R < CURTAIN.corridor);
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
    b.dispose(() => bridges.forEach((x) => x.mat.dispose()));

    const goal = on(C, R, POLE);
    const piece = b.piece("dial", "Dial", goal);
    const gem = new Mesh(faceted(new OctahedronGeometry(0.24, 0)), b.kit.glow(piece.finished ? "paper-dim" : "gold"));
    orient(gem, goal, 0.7);
    b.add(gem);
    const flowers = [polarDir(0.35, 30), polarDir(0.4, 200), polarDir(1.1, 100), polarDir(1.1, 280)].map((d) => {
      const f = shaded(b.kit, new OctahedronGeometry(0.28, 0).scale(1, 0.4, 1), "berry", 0.05);
      orient(f, on(C, R, d), 0.15);
      b.add(f);
      return { f, d };
    });

    const s = new Vector3();
    let dark = 0;
    b.step(({ t }) => {
      sunDir(t, b.reduced, s);
      dark = 0;
      for (const x of bridges) {
        const solid = x.d.dot(s) < -0.05;
        if (solid) dark++;
        if (solid && !x.body) x.body = b.still(box(1.2, 0.2, (MOATS[0].width + 0.2) * R), x.at, x.q);
        if (!solid && x.body) {
          b.world.remove(x.body);
          x.body = null;
        }
      }
      const touch = b.character.body.position.clone().addScaledVector(b.character.up, -b.character.ride * 0.4);
      if (!piece.finished && touch.distanceTo(lift(goal, 0.7).at) < 1.1) piece.done();
    });
    b.frame((_dt, t) => {
      sunDir(t, b.reduced, s);
      sun.position.copy(C).addScaledVector(s, SUN.distance);
      night.quaternion.setFromUnitVectors(Y, s.clone().negate());
      for (const x of bridges) x.mat.opacity = x.body ? 0.85 : 0.12;
      for (const { f, d } of flowers) f.scale.setScalar(0.4 + 0.8 * Math.max(0, d.dot(s)));
      gem.rotation.y = b.reduced ? 0 : t * 1.4;
      gem.material = b.kit.glow(piece.finished ? "paper-dim" : "gold");
    });
    b.status(() => ({ dialBridges: dark }));
  },
};
