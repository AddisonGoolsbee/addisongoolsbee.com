import { Matrix4, Vector3, type BufferGeometry, type Mesh, type Object3D } from "three";
import { boxHull, hullInertia, hullVolume, pointsHull, type Hull } from "./hull";

export type Shape =
  | { type: "sphere"; radius: number }
  | { type: "capsule"; radius: number; half: number }
  | { type: "hull"; hull: Hull };

export const sphere = (radius: number): Shape => ({ type: "sphere", radius });

export const capsule = (radius: number, length: number): Shape => ({
  type: "capsule",
  radius,
  half: Math.max(0, length / 2 - radius),
});

export const box = (x: number, y: number, z: number): Shape => ({ type: "hull", hull: boxHull(x / 2, y / 2, z / 2) });

export interface Centered {
  shape: Shape;
  center: Vector3;
}

export function convex(points: Vector3[]): Centered {
  const raw = pointsHull(points);
  const { centroid } = hullVolume(raw);
  return { shape: { type: "hull", hull: pointsHull(points.map((p) => p.clone().sub(centroid))) }, center: centroid };
}

export function spread(points: Vector3[], max = 64): Vector3[] {
  const all: Vector3[] = [];
  for (const p of points) if (!all.some((q) => q.distanceToSquared(p) < 1e-8)) all.push(p);
  if (all.length <= max) return all;
  const golden = Math.PI * (3 - Math.sqrt(5));
  const picked = new Set<Vector3>();
  for (let i = 0; i < max; i++) {
    const y = 1 - (2 * (i + 0.5)) / max;
    const r = Math.sqrt(1 - y * y);
    const d = new Vector3(Math.cos(golden * i) * r, y, Math.sin(golden * i) * r);
    picked.add(all.reduce((best, p) => (p.dot(d) > best.dot(d) ? p : best), all[0]));
  }
  return [...picked];
}

export function geometryPoints(geometry: BufferGeometry, max = 64): Vector3[] {
  const pos = geometry.getAttribute("position");
  const points: Vector3[] = [];
  for (let i = 0; i < pos.count; i++) points.push(new Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)));
  return spread(points, max);
}

export const convexGeometry = (geometry: BufferGeometry, max?: number) => convex(geometryPoints(geometry, max));

export function convexObject(root: Object3D, max = 64): Centered {
  root.updateMatrixWorld(true);
  const inverse = new Matrix4().copy(root.matrixWorld).invert();
  const points: Vector3[] = [];
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh || mesh.name === "outline") return;
    const m = new Matrix4().multiplyMatrices(inverse, mesh.matrixWorld);
    for (const p of geometryPoints(mesh.geometry, max)) points.push(p.applyMatrix4(m));
  });
  const hull = convex(spread(points, max));
  for (const child of root.children) child.position.sub(hull.center);
  return hull;
}

export function shapeVolume(shape: Shape) {
  if (shape.type === "sphere") return (4 / 3) * Math.PI * shape.radius ** 3;
  if (shape.type === "capsule") return Math.PI * shape.radius ** 2 * (2 * shape.half + (4 / 3) * shape.radius);
  return hullVolume(shape.hull).volume;
}

export function shapeInertia(shape: Shape, mass: number): number[] {
  if (shape.type === "sphere") {
    const i = 0.4 * mass * shape.radius ** 2;
    return [i, 0, 0, 0, i, 0, 0, 0, i];
  }
  if (shape.type === "capsule") {
    const { radius: r, half: h } = shape;
    const vc = Math.PI * r * r * 2 * h;
    const vs = (4 / 3) * Math.PI * r ** 3;
    const mc = (mass * vc) / (vc + vs);
    const ms = mass - mc;
    const iy = mc * r * r * 0.5 + ms * 0.4 * r * r;
    const ix = mc * ((r * r) / 4 + (4 * h * h) / 12) + ms * (0.4 * r * r + h * h + 0.75 * h * r);
    return [ix, 0, 0, 0, iy, 0, 0, 0, ix];
  }
  return hullInertia(shape.hull, mass);
}

export function shapeRadius(shape: Shape) {
  if (shape.type === "sphere") return shape.radius;
  if (shape.type === "capsule") return shape.radius + shape.half;
  return shape.hull.radius;
}
