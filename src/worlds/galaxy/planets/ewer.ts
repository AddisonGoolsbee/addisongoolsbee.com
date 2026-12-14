import { BoxGeometry, CatmullRomCurve3, IcosahedronGeometry, LatheGeometry, Matrix4, Mesh, Quaternion, TubeGeometry, Vector2, Vector3 } from "three";
import { TriMesh, box, capsule, zone } from "../../../engine/physics3d";
import { color, faceted, paint, toon, withOutline } from "../../../engine/style";
import { Y, shaded } from "../kit/art";
import { G, lift, toward } from "../kit/place";
import type { Planet, Spot } from "../kit/types";
import { EWER, LOCKET, TIDE } from "../layout";

const C = EWER.center;
const DEG = Math.PI / 180;
const TO_LOCKET = toward(C, LOCKET.center);
const TO_TIDE = toward(C, TIDE.center);

export const AXIS = TO_LOCKET.clone().add(TO_TIDE).normalize();
const SIDE = TO_TIDE.clone().addScaledVector(AXIS, -TO_TIDE.dot(AXIS)).normalize();
const ACROSS = AXIS.clone().cross(SIDE).normalize();

export const around = (polar: number, az: number) =>
  AXIS.clone()
    .multiplyScalar(Math.cos(polar * DEG))
    .addScaledVector(SIDE, Math.sin(polar * DEG) * Math.cos(az * DEG))
    .addScaledVector(ACROSS, Math.sin(polar * DEG) * Math.sin(az * DEG))
    .normalize();

export const PROFILE: [number, number][] = [
  [0, -5.45],
  [1.5, -5.3],
  [2.7, -4.85],
  [3.1, -4.55],
  [3.9, -3.2],
  [4.5, -1.8],
  [4.7, -0.2],
  [4.5, 1.3],
  [3.8, 2.6],
  [2.8, 3.5],
  [2.0, 4.1],
  [1.85, 4.6],
  [1.9, 5.05],
  [2.5, 5.4],
  [2.6, 5.6],
  [2.2, 5.85],
  [1.4, 6.0],
  [0, 6.0],
];

export const reach = (d: Vector3) => {
  const ry = d.dot(AXIS);
  const rx = Math.sqrt(Math.max(0, 1 - ry * ry));
  let best = 0;
  for (let i = 0; i + 1 < PROFILE.length; i++) {
    const [px, py] = PROFILE[i];
    const ex = PROFILE[i + 1][0] - px;
    const ey = PROFILE[i + 1][1] - py;
    const den = rx * ey - ry * ex;
    if (Math.abs(den) < 1e-9) continue;
    const s = (px * ey - py * ex) / den;
    const u = (ry * px - rx * py) / den;
    if (u >= 0 && u <= 1 && s > best) best = s;
  }
  return best;
};

export const ground = (d: Vector3): Spot => ({ at: C.clone().addScaledVector(d, reach(d)), up: d.clone() });

export const SLOSH = { level: 4.7, rise: 0.15, tilt: 0.9, period: 10, calm: 16, sunk: 0.15 };

export function sloshAt(t: number, reduced: boolean, center = new Vector3()) {
  const phi = (2 * Math.PI * t) / (reduced ? SLOSH.calm : SLOSH.period);
  center.copy(C).addScaledVector(SIDE, SLOSH.tilt * Math.cos(phi)).addScaledVector(ACROSS, SLOSH.tilt * Math.sin(phi));
  return { center, radius: SLOSH.level + SLOSH.rise * Math.sin(2 * phi + 0.6), phi };
}

export const LAMP = around(80, 110);

export const SPOUT = { az: 75, polar: 32, length: 3, width: 1.4, thick: 0.35, top: 6.3, pad: 39.5 };
const HANDLE_AZ = 255;
const HANDLE: [number, number][] = [
  [2.9, 5.0],
  [4.1, 4.75],
  [5.1, 4.0],
  [5.6, 2.9],
  [5.6, 1.7],
  [4.95, 0.5],
];
const GRIP = 0.6;

const handlePoint = ([rho, y]: [number, number]) => C.clone().addScaledVector(AXIS, y).addScaledVector(around(90, HANDLE_AZ), rho);

export const handleTop = (i: number): Spot => {
  const p = handlePoint(HANDLE[i]);
  const up = p.clone().sub(C).normalize();
  return { at: p.addScaledVector(up, GRIP), up };
};

const basis = (up: Vector3, along: Vector3) => new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(up.clone().cross(along).normalize(), up, along));

export const ewer: Planet = {
  id: "ewer",
  name: "Ewer",
  region: "locket",
  center: C,
  size: EWER.radius,
  build(b) {
    b.zone(zone.sphere(C, EWER.radius, { g: G, range: 12, name: "ewer" }));
    const matrix = new Matrix4().compose(C, new Quaternion().setFromUnitVectors(Y, AXIS), new Vector3(1, 1, 1));
    const lathe = () => new LatheGeometry(PROFILE.map(([x, y]) => new Vector2(x, y)), 14);
    b.mesh(TriMesh.fromGeometry(lathe(), matrix, { cell: 1.5, friction: 0.9, restitution: 0.05 }));
    const jug = withOutline(
      new Mesh(
        paint(faceted(lathe()), "moon", 0.06, (p) => {
          const rho = Math.hypot(p.x, p.z);
          if (p.y > 5.8 && rho < 1.5) return color("ink");
          if (p.y > 5.2) return color("gold");
          if (p.y > 2.3 && p.y < 2.9) return color("gold-deep");
          if (p.y < -4.5) return color("dusk");
          if (Math.abs(p.y) < 1.6 && Math.sin(Math.atan2(p.z, p.x) * 7 + p.y * 2.2) > 0.82) return color("lagoon-deep");
          return null;
        }),
        b.kit.lit,
      ),
    );
    jug.applyMatrix4(matrix);
    b.add(jug);

    const points = HANDLE.map(handlePoint);
    b.add(shaded(b.kit, new TubeGeometry(new CatmullRomCurve3(points), 14, GRIP, 6, false), "moon", 0.06));
    for (let i = 0; i + 1 < points.length; i++) {
      const along = points[i + 1].clone().sub(points[i]);
      const length = along.length();
      b.still(capsule(GRIP, length + GRIP * 2), points[i].clone().add(points[i + 1]).multiplyScalar(0.5), new Quaternion().setFromUnitVectors(Y, along.normalize()));
    }

    const spoutUp = around(SPOUT.polar, SPOUT.az);
    const spoutAlong = around(SPOUT.polar + 90, SPOUT.az);
    const spoutTurn = basis(spoutUp, spoutAlong);
    const spoutAt = C.clone().addScaledVector(spoutUp, SPOUT.top - SPOUT.thick / 2);
    b.still(box(SPOUT.width, SPOUT.thick, SPOUT.length), spoutAt, spoutTurn);
    const spout = withOutline(new Mesh(paint(faceted(new BoxGeometry(SPOUT.width, SPOUT.thick, SPOUT.length, 3, 1, 4)), "moon", 0.05, (p) => (p.y > 0 && Math.abs(p.x) < 0.3 ? color("lagoon-deep") : p.y > 0 ? color("gold") : null)), b.kit.lit));
    spout.position.copy(spoutAt);
    spout.quaternion.copy(spoutTurn);
    b.add(spout);

    const water = new Mesh(faceted(new IcosahedronGeometry(1, 3)), toon("lagoon", { transparent: true }));
    (water.material as { opacity: number }).opacity = 0.78;
    b.add(water);
    const wc = new Vector3();
    let wr = SLOSH.level;
    let phi = 0;
    const place = (t: number) => {
      const s = sloshAt(t, b.reduced, wc);
      wr = s.radius;
      phi = s.phi;
    };
    place(0);
    const under = (p: Vector3) => p.distanceTo(wc) < wr - SLOSH.sunk;
    b.hazard({ kind: "sea", at: wc, radius: SLOSH.level - SLOSH.sunk, hit: under });

    const homeDir = around(17, 180);
    b.bloom({ id: "ewer-home", pad: ground(homeDir), to: "locket:ewer", tint: "crystal" });
    b.arrival(b.spot("locket", ground(around(8, 290))));
    const padUp = around(SPOUT.pad, SPOUT.az);
    const padAt = C.clone().addScaledVector(padUp, SPOUT.top / Math.cos((SPOUT.pad - SPOUT.polar) * DEG));
    b.bloom({ id: "ewer-on", pad: { at: padAt, up: padUp }, to: "tide:ewer", tint: "plum" });
    b.spot("tide", ground(around(12, 60)));

    const lamp = ground(LAMP);
    b.beacon("ewer", "Ewer", lamp, { locked: () => under(lamp.at) });
    b.glint(ground(AXIS.clone().negate()));
    b.glint(handleTop(4));
    b.checkpoint(ground(around(160, HANDLE_AZ)));
    b.glint(handleTop(2));
    b.glint(ground(around(95, SPOUT.az)));
    b.glint(ground(around(118, 165)));
    b.glint(ground(around(72, 345)));
    b.glint(lift(ground(AXIS), 1.8));

    const floaters = [ground(around(82, 130)), ground(around(104, 20))].map((s, i) => b.jug(s, 0.45 + i * 0.2, true));
    const g = new Vector3();
    const push = new Vector3();
    b.step(({ t }) => {
      place(t);
      for (const j of floaters) {
        const body = j.body;
        if (body.held) continue;
        const depth = wr - body.position.distanceTo(wc);
        if (depth < -0.3) continue;
        body.wake();
        body.applyForce(push.copy(b.world.gravityAt(body.position, g)).multiplyScalar(-body.mass * Math.min(2.5, Math.max(0, 1 + 4 * depth))));
        body.applyForce(push.copy(body.velocity).multiplyScalar(-body.mass * 2.5));
      }
    });

    const tip = C.clone().addScaledVector(around(SPOUT.polar + (SPOUT.length / 2 / SPOUT.top) / DEG, SPOUT.az), SPOUT.top);
    const down = tip.clone().sub(C).normalize().negate();
    const drop = new IcosahedronGeometry(0.13, 0);
    const pour = Array.from({ length: 7 }, () => {
      const m = new Mesh(drop, b.kit.glow("seafoam"));
      b.add(m);
      return m;
    });
    const spin = new Quaternion();
    b.frame((_dt, t) => {
      water.position.copy(wc);
      water.scale.setScalar(wr);
      water.quaternion.copy(spin.setFromAxisAngle(AXIS, b.reduced ? 0 : phi * 0.5));
      pour.forEach((m, i) => {
        const s = (t * (b.reduced ? 0.6 : 1.1) + i / pour.length) % 1;
        m.position.copy(tip).addScaledVector(down, s * 2.2);
        m.scale.setScalar(1 - 0.5 * s);
      });
    });
    b.status(() => ({ ewerSea: Number(wr.toFixed(2)) }));
  },
};
