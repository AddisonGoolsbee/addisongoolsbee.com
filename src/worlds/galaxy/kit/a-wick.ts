import { BufferAttribute, BufferGeometry, CylinderGeometry, Group, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, OctahedronGeometry, Quaternion, TorusGeometry, Vector2, Vector3 } from "three";
import { color, paint, rock, withOutline } from "../../../engine/style";
import { shaded, type Kit } from "./art";

export const BORE = { tube: 1.5, cut: 1.65, rim: 0.24, pop: 2.6 };

export const boreFrame = (center: Vector3, axis: Vector3) => new Matrix4().compose(center, new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), axis.clone().normalize()), new Vector3(1, 1, 1));

export const mouthDepth = (radius: number) => Math.sqrt(radius * radius - BORE.tube * BORE.tube);

export function boreGeometry(radius: number, arc = 14, segments = 14) {
  const t = BORE.tube;
  const h = mouthDepth(radius);
  const top = Math.asin(t / radius);
  const pts: Vector2[] = [];
  for (let i = 0; i <= arc; i++) {
    const a = Math.PI - top - (i / arc) * (Math.PI - 2 * top);
    pts.push(new Vector2(radius * Math.sin(a), radius * Math.cos(a)));
  }
  for (let i = 1; i < 8; i++) pts.push(new Vector2(t, h - (i / 8) * 2 * h));
  pts.push(pts[0].clone());
  return new LatheGeometry(pts, segments);
}

export function tubeGeometry(radius: number, segments = 12) {
  const t = BORE.tube;
  const h = mouthDepth(radius);
  const pts: Vector2[] = [];
  for (let i = 0; i <= 10; i++) pts.push(new Vector2(t, h - (i / 10) * 2 * h));
  return new LatheGeometry(pts, segments);
}

export function holedBall(kit: Kit, center: Vector3, radius: number, axis: Vector3, tint: string, floor: string, seed: number) {
  const g = rock(radius, seed, 3, 0.03, 1);
  const pos = g.getAttribute("position");
  const keep: number[] = [];
  const a = new Vector3();
  const m = new Vector3();
  const n = axis.clone().normalize();
  for (let i = 0; i < pos.count; i += 3) {
    m.set(0, 0, 0);
    for (let k = 0; k < 3; k++) m.add(a.set(pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k)));
    m.divideScalar(3);
    if (m.clone().projectOnPlane(n).length() < BORE.cut) continue;
    for (let k = 0; k < 3; k++) keep.push(pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k));
  }
  g.dispose();
  const out = new BufferGeometry();
  out.setAttribute("position", new BufferAttribute(new Float32Array(keep), 3));
  out.computeVertexNormals();
  paint(out, tint, 0.07, (c) => (Math.sin(c.x * 1.9 + seed) * Math.cos(c.z * 1.4 - seed) + Math.sin(c.y * 1.3 + seed * 2) * 0.4 > 0.55 ? color(floor) : null));
  const mesh = withOutline(new Mesh(out, kit.lit));
  mesh.position.copy(center);
  return mesh;
}

export function boreView(kit: Kit, center: Vector3, radius: number, axis: Vector3) {
  const g = new Group();
  const h = mouthDepth(radius);
  const inside = new Mesh(paint(tubeGeometry(radius).toNonIndexed(), "night", 0.1), kit.lit);
  g.add(inside);
  for (let i = 1; i < 6; i++) {
    const ring = new Mesh(new TorusGeometry(BORE.tube - 0.02, 0.035, 3, 14), kit.glow(i === 3 ? "gold" : "dusk"));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -h + (i / 6) * 2 * h;
    g.add(ring);
  }
  for (const s of [-1, 1]) {
    const rim = shaded(kit, new TorusGeometry(BORE.tube + 0.12, BORE.rim, 4, 14), "dusk", 0.06);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = s * (h - 0.04);
    g.add(rim);
  }
  g.applyMatrix4(boreFrame(center, axis));
  return g;
}

export function lidView(kit: Kit) {
  const g = new Group();
  g.add(shaded(kit, new CylinderGeometry(BORE.tube + 0.05, BORE.tube + 0.05, 0.28, 12).translate(0, -0.14, 0), "muted", 0.06));
  const knot = shaded(kit, new CylinderGeometry(0.28, 0.34, 0.12, 6).translate(0, 0.06, 0), "berry", 0.05);
  g.add(knot);
  return g;
}

export function postView(kit: Kit) {
  const g = new Group();
  g.add(shaded(kit, new CylinderGeometry(0.1, 0.16, 0.95, 6).translate(0, 0.475, 0), "cream", 0.05));
  g.add(shaded(kit, new CylinderGeometry(0.2, 0.13, 0.14, 6).translate(0, 1.0, 0), "berry", 0.04));
  const flame = new Mesh(new OctahedronGeometry(0.13, 0).scale(1, 1.7, 1), new MeshBasicMaterial({ color: color("gold") }));
  flame.position.y = 1.22;
  g.add(flame);
  return { group: g, flame };
}

export class Round {
  readonly lit: number[];
  done = false;

  constructor(
    readonly count: number,
    readonly burn: number,
  ) {
    this.lit = Array.from({ length: count }, () => -Infinity);
  }

  burning(i: number, t: number) {
    return this.done || t - this.lit[i] < this.burn;
  }

  left(i: number, t: number) {
    return this.done ? 1 : Math.max(0, 1 - (t - this.lit[i]) / this.burn);
  }

  touch(i: number, t: number) {
    if (this.done) return false;
    this.lit[i] = t;
    if (this.lit.every((_, k) => this.burning(k, t))) this.done = true;
    return this.done;
  }

  reset() {
    this.lit.fill(-Infinity);
    this.done = false;
  }
}
