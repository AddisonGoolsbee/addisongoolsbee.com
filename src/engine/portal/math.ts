import { Matrix4, Quaternion, Vector3, Vector4 } from "three";

export const FLIP = new Matrix4().makeRotationY(Math.PI);

const inv = new Matrix4();
const a = new Vector3();
const b = new Vector3();
const s = new Vector3();
const n = new Vector3();
const q = new Vector4();

export function frame(origin: Vector3, into: Vector3, up = new Vector3(0, 1, 0), scale = 1, out = new Matrix4()) {
  const z = into.clone().negate().projectOnPlane(up).normalize();
  const y = up.clone().normalize();
  const x = new Vector3().crossVectors(y, z);
  out.makeBasis(x, y, z).scale(s.setScalar(scale));
  return out.setPosition(origin);
}

export function link(from: Matrix4, to: Matrix4, out = new Matrix4()) {
  return out.multiplyMatrices(to, FLIP).multiply(inv.copy(from).invert());
}

export function parts(m: Matrix4, rotation: Quaternion) {
  m.decompose(a, rotation, s);
  return s.x;
}

export function crossing(inverse: Matrix4, w: number, h: number, from: Vector3, to: Vector3) {
  a.copy(from).applyMatrix4(inverse);
  b.copy(to).applyMatrix4(inverse);
  if (!(a.z > 0 && b.z <= 0)) return -1;
  const t = a.z / (a.z - b.z);
  const x = a.x + (b.x - a.x) * t;
  const y = a.y + (b.y - a.y) * t;
  return Math.abs(x) <= w / 2 && y >= 0 && y <= h ? t : -1;
}

export function local(inverse: Matrix4, p: Vector3, out = new Vector3()) {
  return out.copy(p).applyMatrix4(inverse);
}

export function clipPlane(view: Matrix4, at: Matrix4, out = new Vector4()) {
  a.setFromMatrixPosition(at).applyMatrix4(view);
  n.setFromMatrixColumn(at, 2).transformDirection(view);
  return out.set(n.x, n.y, n.z, -n.dot(a));
}

export function oblique(projection: Matrix4, plane: Vector4) {
  const e = projection.elements;
  q.set(((plane.x >= 0 ? 1 : -1) + e[8]) / e[0], ((plane.y >= 0 ? 1 : -1) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
  const k = 2 / plane.dot(q);
  e[2] = plane.x * k;
  e[6] = plane.y * k;
  e[10] = plane.z * k + 1;
  e[14] = plane.w * k;
  return projection;
}
