import { BackSide, Box3, BoxGeometry, type BufferGeometry, CatmullRomCurve3, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, AdditiveBlending, RingGeometry, Quaternion, TubeGeometry, Vector2, Vector3 } from "three";
import { TriMesh, box, capsule, zone, type Body } from "../../../engine/physics3d";
import type { Jug } from "../../../engine/props/jug";
import { HULL_PROFILE } from "../../../engine/props/jug/model";
import { DEFAULT_TINT } from "../../../engine/props/jug/parts";
import { color, faceted, hash, paint, toon, withOutline } from "../../../engine/style";
import { Y, shaded } from "../kit/art";
import { plume } from "../kit/cues-plume";
import { lampTrail } from "../kit/cues-trail";
import { G, lift } from "../kit/place";
import type { Builder, Planet, Spot } from "../kit/types";
import { EWER, TIDE } from "../layout";

const C = EWER.center;
const DEG = Math.PI / 180;
const TO_TIDE = TIDE.center.clone().sub(C).normalize();
const S = 1.5;

export const AXIS = new Vector3(-1, 0, 0);
const SIDE = TO_TIDE.clone().addScaledVector(AXIS, -TO_TIDE.dot(AXIS)).normalize();
const ACROSS = AXIS.clone().cross(SIDE).normalize();

export const around = (polar: number, az: number) =>
  AXIS.clone()
    .multiplyScalar(Math.cos(polar * DEG))
    .addScaledVector(SIDE, Math.sin(polar * DEG) * Math.cos(az * DEG))
    .addScaledVector(ACROSS, Math.sin(polar * DEG) * Math.sin(az * DEG))
    .normalize();

const RAW: [number, number][] = [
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

export const PROFILE = RAW.map(([x, y]): [number, number] => [x * S, y * S]);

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

export const SLOSH = { level: 4.7 * S, rise: 0.15 * S, tilt: 0.9 * S, period: 10, calm: 16, sunk: 0.15 };

export function sloshAt(t: number, reduced: boolean, center = new Vector3()) {
  const phi = (2 * Math.PI * t) / (reduced ? SLOSH.calm : SLOSH.period);
  center.copy(C).addScaledVector(SIDE, SLOSH.tilt * Math.cos(phi)).addScaledVector(ACROSS, SLOSH.tilt * Math.sin(phi));
  return { center, radius: SLOSH.level + SLOSH.rise * Math.sin(2 * phi + 0.6), phi };
}

const seaAt = new Vector3();
export const flood = (p: Vector3) => {
  let low = Infinity;
  for (let i = 0; i < 96; i++) {
    const w = sloshAt((i / 96) * SLOSH.period, false, seaAt);
    low = Math.min(low, p.distanceTo(w.center) - (w.radius - SLOSH.sunk));
  }
  return low;
};

export const TIDE_MARK = { dry: 0.15, wet: "turquoise", line: "seafoam" };
export function stain(geometry: BufferGeometry, matrix?: Matrix4) {
  const pos = geometry.getAttribute("position");
  const col = geometry.getAttribute("color");
  const marks = new Uint8Array(pos.count / 3);
  const v = new Vector3();
  const wet = color(TIDE_MARK.wet);
  const line = color(TIDE_MARK.line);
  for (let f = 0; f < marks.length; f++) {
    let lo = Infinity;
    let hi = -Infinity;
    for (let k = 0; k < 3; k++) {
      v.fromBufferAttribute(pos, f * 3 + k);
      if (matrix) v.applyMatrix4(matrix);
      const m = flood(v);
      lo = Math.min(lo, m);
      hi = Math.max(hi, m);
    }
    if (lo >= TIDE_MARK.dry) continue;
    marks[f] = hi >= TIDE_MARK.dry ? 2 : 1;
    const c = marks[f] === 2 ? line : wet;
    const j = 0.94 + 0.12 * hash(v.x * 7.1, v.y * 7.3, v.z * 7.7);
    for (let k = 0; k < 3; k++) col.setXYZ(f * 3 + k, c.r * j, c.g * j, c.b * j);
  }
  col.needsUpdate = true;
  geometry.userData.tide = marks;
  return geometry;
}

export const WARN = { ahead: 3, step: 0.1, rings: 3, wide: 2.2, fly: 0.05, chord: 5, near: 12, land: 0.35 };
export const tideIn = (p: Vector3, t: number, reduced: boolean, margin = 0) => {
  const n = Math.round(WARN.ahead / WARN.step);
  for (let i = 0; i <= n; i++) {
    const w = sloshAt(t + (i * WARN.ahead) / n, reduced, seaAt);
    if (p.distanceTo(w.center) < w.radius - SLOSH.sunk + margin) return (i * WARN.ahead) / n;
  }
  return Infinity;
};

export const SPOUT = { az: 75, polar: 32, length: 3 * S, width: 1.4 * S, thick: 0.35 * S, top: 6.3 * S, pad: 39.5 };
const HANDLE_AZ = 255;
const HANDLE = (
  [
    [2.9, 5.0],
    [4.1, 4.75],
    [5.1, 4.0],
    [5.6, 2.9],
    [5.6, 1.7],
    [4.95, 0.5],
  ] as [number, number][]
).map(([rho, y]): [number, number] => [rho * S, y * S]);
const GRIP = 0.6 * S;
const basis = (up: Vector3, along: Vector3) => new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(up.clone().cross(along).normalize(), up, along));
export const RISE = 24;

const handlePoint = ([rho, y]: [number, number]) => C.clone().addScaledVector(AXIS, y).addScaledVector(around(90, HANDLE_AZ), rho);
const CURVE = new CatmullRomCurve3(HANDLE.map(handlePoint));

export const DECK = { lift: 0.12, back: 1.6, segs: 12, wide: 2.4, thick: 0.3, curb: 0.6, rail: 0.22 };
export const onHandle = (t: number, side = 0): Spot => {
  const c = CURVE.getPoint(t);
  const along = CURVE.getTangent(t);
  const up = c.clone().sub(C).projectOnPlane(along).normalize();
  return { at: c.addScaledVector(up, GRIP + DECK.lift).addScaledVector(up.clone().cross(along).normalize(), side), up };
};
export const handleTop = (i: number) => onHandle(i / (HANDLE.length - 1));
const alongAt = (t: number) => CURVE.getTangent(t);

export const SHELF = { t: 0.45, long: 2.6, wide: DECK.wide, deep: 0.5, sit: 0.55 };
const shelfMid = onHandle(SHELF.t);
const shelfUp = shelfMid.up;
const shelfAlong = alongAt(SHELF.t).projectOnPlane(shelfUp).normalize();
const shelfTurn = basis(shelfUp, shelfAlong);
export const SHELF_TOP: Spot = { at: shelfMid.at.clone().addScaledVector(shelfAlong, SHELF.sit), up: shelfUp.clone() };
const onShelf = (x: number, y: number, z: number) => new Vector3(x, y, z).applyQuaternion(shelfTurn).add(shelfMid.at);
export const SHELF_LAMP = { size: 2.4, cap: 0.43 * 2.4 };
export const SHELF_STEP = [-1, 1].map((x): Spot => ({ at: onShelf(x * (SHELF.wide / 2 - DECK.rail / 2), DECK.curb, SHELF.long / 2 - DECK.rail / 2), up: shelfUp.clone() }));
const DECK_TO = (() => {
  let t = SHELF.t;
  while (onHandle(t).at.distanceTo(shelfMid.at) < SHELF.long / 2 - 0.25) t -= 0.002;
  return t;
})();

export const deckPoints = () => [onHandle(0).at.addScaledVector(alongAt(0), -DECK.back), ...Array.from({ length: DECK.segs + 1 }, (_, k) => onHandle((DECK_TO * k) / DECK.segs).at)];
export const deckSpans = () => {
  const pts = deckPoints();
  return pts.slice(1).map((q, k) => {
    const p = pts[k];
    const along = q.clone().sub(p);
    const length = along.length();
    along.divideScalar(length);
    const up = p.clone().add(q).multiplyScalar(0.5).sub(C).projectOnPlane(along).normalize();
    return { mid: p.clone().add(q).multiplyScalar(0.5), along, up, length, turn: basis(up, along) };
  });
};

export const TRAIL = { pairs: 5, from: 0.03, to: DECK_TO - 0.02, rest: 0.22 };
const railTop = (t: number, side: number): Spot => {
  const s = onHandle(t, side * (DECK.wide / 2 - DECK.rail / 2));
  return { at: s.at.addScaledVector(s.up, DECK.curb), up: s.up };
};
export const handleTrail = () => Array.from({ length: TRAIL.pairs }, (_, k) => TRAIL.from + ((TRAIL.to - TRAIL.from) * k) / (TRAIL.pairs - 1)).flatMap((t) => [railTop(t, -1), railTop(t, 1)]);

export const LID = { polar: 21, curb: 0.6, thick: 0.25, sink: 0.1, seg: 0.8, gaps: [[HANDLE_AZ, 23], [SPOUT.az, 19]] as [number, number][] };
export const lidSpans = () => {
  const rho = reach(around(LID.polar, 0)) * Math.sin(LID.polar * DEG);
  const gaps = [...LID.gaps].sort((a, b) => a[0] - b[0]);
  return gaps.flatMap(([at, half], i) => {
    const [next, nextHalf] = gaps[(i + 1) % gaps.length];
    const from = at + half;
    const to = next - nextHalf + (i + 1 === gaps.length ? 360 : 0);
    const n = Math.ceil(((to - from) * DEG * rho) / LID.seg);
    return Array.from({ length: n }, (_, k) => {
      const a = from + ((to - from) * k) / n;
      const b = from + ((to - from) * (k + 1)) / n;
      const p = ground(around(LID.polar, a)).at;
      const q = ground(around(LID.polar, b)).at;
      const along = q.clone().sub(p);
      const length = along.length();
      along.divideScalar(length);
      const up = around(LID.polar, (a + b) / 2);
      return { mid: p.add(q).multiplyScalar(0.5), up, length, turn: basis(up, along) };
    });
  });
};

const X = new Vector3(1, 0, 0);
export const DRUM = { inner: 5.5, outer: 6.5, back: 0.8, length: 9, ring: 1.5, deck: 0.3, staves: 16, omega: 0.4, calm: 0.28, spin: 2.19, box: 4.8, axle: 0.45, axleReach: 1.4, rails: 3, railHigh: 0.6 };
const D = C.clone().addScaledVector(AXIS, -reach(AXIS.clone().negate()) - 0.03);
const TOTAL = DRUM.back + DRUM.length;
const FLOOR = DRUM.inner - DRUM.deck;
const STAVE_END = DRUM.back + DRUM.length - DRUM.ring;
const AXLE_END = DRUM.back + 5.2;
const radial = (angle: number) => new Vector3(0, Math.cos(angle), Math.sin(angle));
export const drumPoint = (x: number, angle: number, r: number) => D.clone().addScaledVector(X, x).addScaledVector(radial(angle), r);
export const floorSpot = (x: number, angle: number, h = 0): Spot => ({ at: drumPoint(x, angle, FLOOR - h), up: radial(angle).negate() });
export const DRUM_SPOTS = {
  axis: D.clone(),
  mouth: floorSpot(TOTAL - DRUM.ring / 2, Math.PI),
  out: floorSpot(TOTAL - DRUM.ring / 2, Math.PI * 0.5),
  checkpoint: floorSpot(TOTAL - DRUM.ring / 2, Math.PI * 1.5),
  rim: { at: drumPoint(TOTAL - 1.2, 0, DRUM.outer), up: radial(0) } as Spot,
  lip: { at: drumPoint(TOTAL, Math.PI * 1.5, (FLOOR + DRUM.outer) / 2), up: X.clone() } as Spot,
  lamp: { at: D.clone().addScaledVector(X, AXLE_END + DRUM.axle), up: X.clone() } as Spot,
  rails: Array.from({ length: DRUM.rails }, (_, i) => Math.PI * 1.25 + (i * Math.PI * 2) / DRUM.rails),
};
export const turnAt = (t: number, reduced: boolean) => t * (reduced ? DRUM.calm : DRUM.omega);
export const railHit = (p: Vector3) => {
  const d = p.clone().sub(D);
  if (d.x < DRUM.back || d.x > STAVE_END) return false;
  const r = Math.hypot(d.y, d.z);
  if (r > FLOOR + 0.15 || r < FLOOR - DRUM.railHigh - 0.2) return false;
  const a = Math.atan2(d.z, d.y);
  return DRUM_SPOTS.rails.some((rail) => Math.abs(Math.atan2(Math.sin(a - rail), Math.cos(a - rail))) * r < 0.45);
};

export function drumGeometry() {
  const pts = [
    [0, 0],
    [DRUM.outer, 0],
    [DRUM.outer, TOTAL],
    [FLOOR, TOTAL],
    [FLOOR, STAVE_END],
    [DRUM.inner, STAVE_END],
    [DRUM.inner, DRUM.back],
    [0, DRUM.back],
  ].map(([r, y]) => new Vector2(r, y));
  return new LatheGeometry(pts, 20);
}
const drumMatrix = () => new Matrix4().compose(D, new Quaternion().setFromUnitVectors(Y, X), new Vector3(1, 1, 1));

function rail(b: Builder, angle: number) {
  const g = new Group();
  const length = STAVE_END - DRUM.back;
  const bar = shaded(b.kit, new BoxGeometry(0.3, 0.2, length), "berry", 0.06);
  bar.position.set(0, 0.1, 0);
  g.add(bar);
  const spike = paint(faceted(new ConeGeometry(0.11, DRUM.railHigh, 4).translate(0, DRUM.railHigh / 2, 0)), "berry", 0.12);
  for (let z = -length / 2 + 0.2; z < length / 2; z += 0.34) {
    const m = new Mesh(spike, b.kit.lit);
    m.position.set(Math.sin(z * 7) * 0.08, 0.1, z);
    m.rotation.set(Math.sin(z * 3.1) * 0.25, z, Math.cos(z * 2.3) * 0.25);
    g.add(m);
  }
  const up = radial(angle).negate();
  g.position.copy(drumPoint(DRUM.back + length / 2, angle, FLOOR));
  g.quaternion.copy(basis(up, X));
  return g;
}

export const MARK = { high: 11, sea: 21, scale: 3.4, bob: 0.3 };
const MARK_ROWS: [number, number][] = [[0, 0], ...HULL_PROFILE, [0.046, 0.53], [0.036, 0.537], [0, 0.537]];
const MARK_TALL = MARK_ROWS[MARK_ROWS.length - 1][1] * MARK.scale;

function jugMark(b: Builder, jug: Jug, high: number) {
  const geo = faceted(new LatheGeometry(MARK_ROWS.map(([r, y]) => new Vector2(r * MARK.scale, y * MARK.scale - MARK_TALL / 2)), 10));
  const mark = withOutline(new Mesh(geo, new MeshBasicMaterial({ color: color(DEFAULT_TINT) })));
  mark.name = "jug-mark";
  mark.userData = { body: jug.body, size: MARK_TALL };
  mark.raycast = () => undefined;
  b.add(mark);
  const up = new Vector3();
  const side = new Vector3();
  b.frame((_dt, t, eye) => {
    b.world.gravityAt(jug.body.position, up).negate();
    mark.visible = !jug.body.held && up.lengthSq() > 0;
    if (!mark.visible) return;
    up.normalize();
    mark.position.copy(jug.body.position).addScaledVector(up, high + (b.reduced ? 0 : Math.sin(t * 1.3) * MARK.bob));
    side.copy(mark.position).sub(eye).normalize();
    side.multiplyScalar(-side.dot(up)).add(up);
    mark.quaternion.setFromUnitVectors(Y, side.lengthSq() > 1e-4 ? side.normalize() : up);
  });
}

export const COLUMN = { from: 1, marks: 11, wide: 0.3, tall: 0.6, fall: 1.2, fade: 1, glow: 0.62, tints: ["seafoam", "gold"] };

function jugColumn(b: Builder, jug: Jug, tint: string) {
  const geo = faceted(new ConeGeometry(COLUMN.wide, COLUMN.tall, 4).rotateX(Math.PI));
  const marks = new InstancedMesh(geo, b.kit.glow(tint), COLUMN.marks);
  marks.name = "jug-column";
  marks.userData.body = jug.body;
  marks.frustumCulled = false;
  marks.raycast = () => undefined;
  b.add(marks);
  const halo = new Mesh(new IcosahedronGeometry(COLUMN.glow, 1), new MeshBasicMaterial({ color: color(tint), transparent: true, opacity: 0.4, blending: AdditiveBlending, depthWrite: false, side: BackSide }));
  halo.name = "jug-glow";
  halo.userData.body = jug.body;
  halo.raycast = () => undefined;
  b.add(halo);
  const span = RISE - COLUMN.from;
  const gap = span / COLUMN.marks;
  const up = new Vector3();
  const at = new Vector3();
  const turn = new Quaternion();
  const size = new Vector3();
  const m = new Matrix4();
  b.frame((_dt, t) => {
    b.world.gravityAt(jug.body.position, up).negate();
    marks.visible = halo.visible = !jug.body.held && up.lengthSq() > 0;
    if (!marks.visible) return;
    up.normalize();
    halo.position.copy(jug.body.position);
    turn.setFromUnitVectors(Y, up);
    const slide = b.reduced ? 0 : t * COLUMN.fall;
    for (let k = 0; k < COLUMN.marks; k++) {
      const h = (((k * gap - slide) % span) + span) % span;
      size.setScalar(Math.min(1, (h + gap / 2) / COLUMN.fade, (span - h) / COLUMN.fade));
      at.copy(jug.body.position).addScaledVector(up, COLUMN.from + h);
      marks.setMatrixAt(k, m.compose(at, turn, size));
    }
    marks.instanceMatrix.needsUpdate = true;
  });
}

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
          const rho = Math.hypot(p.x, p.z) / S;
          const y = p.y / S;
          if (y > 5.8 && rho < 1.5) return color("ink");
          if (y > 5.2) return color("gold");
          if (y > 2.3 && y < 2.9) return color("gold-deep");
          if (y < -4.5) return color("dusk");
          if (Math.abs(y) < 1.6 && Math.sin(Math.atan2(p.z, p.x) * 7 + y * 2.2) > 0.82) return color("lagoon-deep");
          return null;
        }),
        b.kit.lit,
      ),
    );
    stain(jug.geometry, matrix);
    jug.name = "ewer-body";
    jug.applyMatrix4(matrix);
    b.add(jug);

    b.zone(zone.cylinder(D.clone(), D.clone().addScaledVector(X, TOTAL), DRUM.outer, { g: G, round: 1, range: 5, name: "ewer-drum" }));
    b.zone(zone.spin(D.clone(), X, DRUM.spin, new Box3(new Vector3(D.x + DRUM.back, D.y - DRUM.box, D.z - DRUM.box), new Vector3(D.x + TOTAL, D.y + DRUM.box, D.z + DRUM.box)), { priority: 2, name: "ewer-spin" }));
    const mouth = new Box3(new Vector3(D.x + TOTAL - 0.2, D.y - FLOOR, D.z - FLOOR), new Vector3(D.x + TOTAL + 1.2, D.y + FLOOR, D.z + FLOOR));
    b.zone(zone.cylinder(D.clone().addScaledVector(X, TOTAL - 0.2), D.clone().addScaledVector(X, TOTAL + 1.2), 0.01, { g: -G, round: 0.01, range: FLOOR - 1.5, priority: 4, name: "ewer-mouth", region: mouth }));
    b.zone(zone.cylinder(D.clone().addScaledVector(X, DRUM.back), D.clone().addScaledVector(X, AXLE_END), DRUM.axle, { g: G, round: DRUM.axle, range: DRUM.axleReach, priority: 3, name: "ewer-axle" }));
    b.mesh(TriMesh.fromGeometry(drumGeometry(), drumMatrix(), { cell: 1.5, friction: 0.9, restitution: 0.05 }));
    const shell = withOutline(new Mesh(paint(faceted(drumGeometry()), "moon", 0.06, (p) => (Math.hypot(p.x, p.z) < DRUM.inner + 0.05 ? (p.y > STAVE_END - 0.05 ? color("gold-deep") : color("dusk")) : p.y > TOTAL - 0.6 || p.y < 0.6 ? color("gold") : Math.sin(Math.atan2(p.z, p.x) * 10) > 0.7 ? color("lagoon-deep") : null)), b.kit.lit));
    shell.applyMatrix4(drumMatrix());
    b.add(shell);
    const axleLength = AXLE_END - DRUM.back;
    const axleAt = D.clone().addScaledVector(X, DRUM.back + axleLength / 2);
    const axleTurn = new Quaternion().setFromUnitVectors(Y, X);
    b.still(capsule(DRUM.axle, axleLength + DRUM.axle * 2), axleAt, axleTurn, { name: "ewer-axle" });
    const axle = shaded(b.kit, new CylinderGeometry(DRUM.axle, DRUM.axle, axleLength, 8), "gold", 0.05);
    axle.position.copy(axleAt);
    axle.quaternion.copy(axleTurn);
    const knob = shaded(b.kit, new IcosahedronGeometry(DRUM.axle, 1), "gold", 0.05);
    knob.position.copy(D).addScaledVector(X, AXLE_END);
    b.add(axle, knob);

    const staveWidth = 2 * (DRUM.inner - DRUM.deck / 2) * Math.tan(Math.PI / DRUM.staves) + 0.04;
    const staveLength = STAVE_END - DRUM.back;
    const staveGeo = paint(faceted(new BoxGeometry(staveWidth, DRUM.deck, staveLength, 1, 1, 3)), "moon", 0.06, (p) => (p.y > 0 && Math.abs(p.x) > staveWidth / 2 - 0.2 ? color("dusk") : null));
    const stavePose = (k: number, turn: number, at = new Vector3(), q = new Quaternion()) => {
      const a = turn + (k * Math.PI * 2) / DRUM.staves;
      at.copy(drumPoint(DRUM.back + staveLength / 2, a, DRUM.inner - DRUM.deck / 2));
      q.copy(basis(radial(a).negate(), X));
      return { at, q };
    };
    const staves: Body[] = Array.from({ length: DRUM.staves }, (_, k) => {
      const pose = stavePose(k, 0);
      const body = b.body({ shape: box(staveWidth, DRUM.deck, staveLength), kind: "kinematic", position: pose.at.clone(), quaternion: pose.q.clone(), friction: 0.95, restitution: 0.02, grabbable: false, name: "ewer-stave" });
      const m = withOutline(new Mesh(staveGeo, b.kit.lit));
      b.add(m);
      b.world.bind(body, m);
      return body;
    });
    for (const a of DRUM_SPOTS.rails) b.add(rail(b, a));
    b.hazard({ kind: "thistle", at: D.clone().addScaledVector(X, DRUM.back + staveLength / 2), radius: DRUM.inner, hit: railHit });
    let turn = 0;
    const sat = new Vector3();
    const sq = new Quaternion();
    b.step(({ h, t }) => {
      turn = turnAt(t, b.reduced);
      staves.forEach((body, k) => {
        const pose = stavePose(k, turn, sat, sq);
        body.drive(pose.at, pose.q, h);
      });
    });

    const points = HANDLE.map(handlePoint);
    const tube = shaded(b.kit, new TubeGeometry(CURVE, 14, GRIP, 6, false), "moon", 0.06);
    stain(tube.geometry);
    tube.name = "ewer-handle";
    b.add(tube);
    for (let i = 0; i + 1 < points.length; i++) {
      const along = points[i + 1].clone().sub(points[i]);
      const length = along.length();
      b.still(capsule(GRIP, length + GRIP * 2), points[i].clone().add(points[i + 1]).multiplyScalar(0.5), new Quaternion().setFromUnitVectors(Y, along.normalize()));
    }
    const plank = (w: number, h: number, l: number, at: Vector3, turn: Quaternion, tint: string) => {
      b.still(box(w, h, l), at, turn, { friction: 0.95 });
      const m = shaded(b.kit, new BoxGeometry(w, h, l), tint, 0.05);
      m.position.copy(at);
      m.quaternion.copy(turn);
      b.add(m);
    };
    for (const span of deckSpans()) {
      const long = span.length + 0.12;
      const side = span.up.clone().cross(span.along).normalize();
      plank(DECK.wide, DECK.thick, long, span.mid.clone().addScaledVector(span.up, -DECK.thick / 2), span.turn, "paper-dim");
      for (const k of [-1, 1]) plank(DECK.rail, DECK.curb, long, span.mid.clone().addScaledVector(span.up, DECK.curb / 2).addScaledVector(side, k * (DECK.wide / 2 - DECK.rail / 2)), span.turn, "gold-deep");
    }
    for (const span of lidSpans()) plank(LID.thick, LID.curb + LID.sink, span.length + 0.06, span.mid.clone().addScaledVector(span.up, (LID.curb - LID.sink) / 2), span.turn, "gold-deep");
    const dusk = toon("dusk");
    lampTrail(b, handleTrail(), "gold", dusk);
    lampTrail(b, SHELF_STEP, "gold", dusk, SHELF_LAMP.size);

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
    water.name = "ewer-sea";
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
    b.arrival(b.spot("locket", ground(around(8, 290))), ground(around(30, 228)).at);
    const padUp = around(SPOUT.pad, SPOUT.az);
    const padAt = C.clone().addScaledVector(padUp, SPOUT.top / Math.cos((SPOUT.pad - SPOUT.polar) * DEG));
    b.bloom({ id: "ewer-on", pad: { at: padAt, up: padUp }, to: "tide:ewer", tint: "plum" });
    b.spot("tide", ground(around(12, 60)));

    b.beacon("ewer", "Ewer", DRUM_SPOTS.lamp);
    b.glint(DRUM_SPOTS.rim);
    b.glint(onHandle(0.12, -0.6));
    b.checkpoint(ground(around(19, HANDLE_AZ)), handleTop(1).at);
    b.glint(onHandle(0.3, 0.6));
    b.glint(ground(around(95, SPOUT.az)));
    b.glint(ground(around(118, 165)));
    b.glint(ground(around(72, 345)));
    b.glint(lift(ground(AXIS), 1.8));
    b.glint({ at: drumPoint(DRUM.back + 2.4, Math.PI, 2.6), up: radial(Math.PI).negate() });
    b.glint(floorSpot(DRUM.back + 3.5, 0, 0));
    b.glint({ at: drumPoint(DRUM.back + 2.2, Math.PI * 0.75, DRUM.axle), up: radial(Math.PI * 0.75) });
    b.checkpoint(DRUM_SPOTS.checkpoint);
    b.checkpoint(onHandle(TRAIL.rest), SHELF_TOP.at);
    b.spot("lip", DRUM_SPOTS.lip);
    b.bloom({ id: "ewer-out", pad: DRUM_SPOTS.out, to: "ewer:lip", tint: "crystal" });

    plank(SHELF.wide, SHELF.deep, SHELF.long, onShelf(0, -SHELF.deep / 2, 0), shelfTurn, "gold");
    for (const [x, z, w, l] of [
      [0, SHELF.long / 2 - DECK.rail / 2, SHELF.wide, DECK.rail],
      [SHELF.wide / 2 - DECK.rail / 2, 0, DECK.rail, SHELF.long],
      [-SHELF.wide / 2 + DECK.rail / 2, 0, DECK.rail, SHELF.long],
    ]) {
      const at = onShelf(x, DECK.curb / 2, z);
      b.still(box(w, DECK.curb, l), at, shelfTurn, { friction: 0.9 });
      const lip = new Mesh(new BoxGeometry(w, DECK.curb, l), b.kit.glow("gold-hi"));
      lip.position.copy(at);
      lip.quaternion.copy(shelfTurn);
      b.add(withOutline(lip));
    }

    const floaters = [ground(around(82, 200)), SHELF_TOP].map((s, i) => b.jug(s, 0.45 + i * 0.2, true));
    floaters.forEach((j, i) => {
      plume(b, j, RISE, COLUMN.tints[i]);
      jugMark(b, j, i ? MARK.high : MARK.sea);
      jugColumn(b, j, COLUMN.tints[i]);
    });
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
    const warn = new Group();
    warn.name = "ewer-tide-warn";
    const ripple = new RingGeometry(0.86, 1, 28);
    const ripples = Array.from({ length: WARN.rings }, () => {
      const m = new Mesh(ripple, new MeshBasicMaterial({ color: color("seafoam"), transparent: true, blending: AdditiveBlending, depthWrite: false }));
      m.raycast = () => undefined;
      warn.add(m);
      return m;
    });
    const aloft = new Group();
    aloft.name = "ewer-tide-feet";
    for (const m of ripples) {
      const twin = new Mesh(ripple, m.material);
      twin.raycast = () => undefined;
      aloft.add(twin);
    }
    b.add(warn, aloft);
    let left = Infinity;
    const flat = new Quaternion();
    const Z = new Vector3(0, 0, 1);
    const below = new Vector3();
    const facing = new Vector3();
    const path = new Vector3();
    const last = new Vector3();
    const vel = new Vector3();
    const pull = new Vector3();
    const chord = new Vector3();
    const sea = new Vector3();
    const steer = new Vector3();
    const side = new Vector3();
    const drift = new Vector3();
    const fall = new Vector3();
    const flight = (t: number) => {
      const c = b.character;
      path.copy(c.feet);
      last.copy(path);
      vel.copy(c.body.velocity);
      const fwd = c.heading(steer);
      side.crossVectors(fwd, c.up);
      steer.multiplyScalar(c.input.z).addScaledVector(side, c.input.x);
      if (steer.lengthSq() > 1) steer.normalize();
      const pushing = steer.lengthSq() > 1e-6;
      const top = c.o.speed * (c.input.run ? c.o.sprint : 1);
      steer.multiplyScalar(top);
      const most = (top / (pushing ? c.o.accel : c.o.stop)) * c.o.air * WARN.fly;
      const n = Math.round(WARN.ahead / WARN.fly);
      for (let i = 1; i <= n; i++) {
        const dt = i * WARN.fly;
        b.world.gravityAt(path, pull);
        const strength = pull.length();
        if (strength > 0.05) {
          drift.copy(steer).sub(vel).projectOnPlane(fall.copy(pull).divideScalar(strength));
          if (drift.length() > most) drift.setLength(most);
          vel.add(drift);
        }
        vel.addScaledVector(pull, WARN.fly);
        path.addScaledVector(vel, WARN.fly);
        const w = sloshAt(t + dt, b.reduced, sea);
        const wet = path.distanceTo(w.center) < w.radius - SLOSH.sunk;
        facing.copy(path).sub(C).normalize();
        const solid = path.distanceTo(C) <= reach(facing);
        if (i % WARN.chord && !wet && !solid) continue;
        chord.copy(path).sub(last);
        const len = chord.length();
        const hit = len > 1e-6 ? b.world.raycast(last, chord.divideScalar(len), len, (x) => x !== c.body && x !== c.legs) : null;
        last.copy(path);
        if (hit) {
          below.copy(hit.point);
          facing.copy(hit.point).sub(C).normalize();
          return dt + tideIn(hit.point, t + dt, b.reduced, WARN.land);
        }
        if (wet) {
          facing.copy(path).sub(w.center).normalize();
          below.copy(w.center).addScaledVector(facing, w.radius);
          return dt;
        }
        if (solid) {
          below.copy(ground(facing).at);
          return dt + tideIn(below, t + dt, b.reduced, WARN.land);
        }
      }
      return Infinity;
    };
    const toEye = new Vector3();
    b.frame((_dt, t, eye) => {
      const c = b.character;
      const feet = c.feet;
      const air = !c.grounded;
      left = Infinity;
      if (feet.distanceTo(C) < EWER.radius + WARN.near) {
        if (air) left = flight(t);
        else {
          below.copy(feet);
          facing.copy(c.up);
          left = tideIn(feet, t, b.reduced);
        }
      }
      warn.visible = left > 0 && left <= WARN.ahead;
      aloft.visible = warn.visible && air;
      if (!warn.visible) return;
      const urge = air ? 1 : 1 - left / WARN.ahead;
      warn.position.copy(below).addScaledVector(facing, 0.06);
      warn.quaternion.copy(flat.setFromUnitVectors(Z, facing));
      aloft.position.copy(feet);
      aloft.quaternion.copy(flat.setFromUnitVectors(Z, toEye.copy(eye).sub(feet).normalize()));
      ripples.forEach((m, i) => {
        const k = ((b.reduced ? 0.5 : 0.9 + 1.6 * urge) * t + i / WARN.rings) % 1;
        m.scale.setScalar(0.4 + WARN.wide * k);
        aloft.children[i].scale.copy(m.scale);
        (m.material as MeshBasicMaterial).opacity = (0.35 + 0.65 * urge) * (1 - k);
      });
    });
    b.status(() => ({ ewerSea: Number(wr.toFixed(2)), ewerTurn: Number(turn.toFixed(2)), ewerTide: Number.isFinite(left) ? Number(left.toFixed(1)) : -1 }));
  },
};
