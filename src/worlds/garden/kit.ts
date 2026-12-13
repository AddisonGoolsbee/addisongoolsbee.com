import * as THREE from "three";
import { hash, toon } from "../../engine/style";

const v = new THREE.Vector3();
const w = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export class Shape {
  pos: number[] = [];
  col: number[] = [];

  get empty() {
    return this.pos.length === 0;
  }

  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, color: THREE.Color, jitter = 0.07) {
    const j = 1 - jitter + 2 * jitter * hash(a.x + b.x * 3.1, a.y + c.y * 1.7, a.z + b.z * 2.3);
    this.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    for (let k = 0; k < 3; k++) this.col.push(color.r * j, color.g * j, color.b * j);
  }

  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, color: THREE.Color, jitter = 0.07) {
    this.tri(a, b, c, color, jitter);
    this.tri(a, c, d, color, jitter);
  }

  tube(from: THREE.Vector3, to: THREE.Vector3, r0: number, r1: number, sides: number, color: THREE.Color, cap = false) {
    const axis = w.subVectors(to, from);
    const len = axis.length();
    if (len < 1e-5) return;
    axis.divideScalar(len);
    const ref = Math.abs(axis.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : UP;
    const u = new THREE.Vector3().crossVectors(axis, ref).normalize();
    const s = new THREE.Vector3().crossVectors(axis, u);
    const ring = (c: THREE.Vector3, r: number, i: number) => {
      const t = (i / sides) * Math.PI * 2;
      return c.clone().addScaledVector(u, Math.cos(t) * r).addScaledVector(s, Math.sin(t) * r);
    };
    for (let i = 0; i < sides; i++) {
      const a = ring(from, r0, i);
      const b = ring(from, r0, i + 1);
      const c = ring(to, r1, i + 1);
      const d = ring(to, r1, i);
      this.quad(a, b, c, d, color);
      if (cap && r1 > 0.002) this.tri(to, d, c, color);
    }
  }

  path(points: THREE.Vector3[], r0: number, r1: number, sides: number, color: THREE.Color | ((t: number) => THREE.Color)) {
    for (let i = 0; i < points.length - 1; i++) {
      const t0 = i / (points.length - 1);
      const t1 = (i + 1) / (points.length - 1);
      const c = typeof color === "function" ? color(t0) : color;
      this.tube(points[i], points[i + 1], r0 + (r1 - r0) * t0, r0 + (r1 - r0) * t1, sides, c);
    }
  }

  ico(center: THREE.Vector3, r: number, color: THREE.Color, squash = 1, detail = 0, spin = 0) {
    const g = new THREE.IcosahedronGeometry(r, detail);
    const p = g.getAttribute("position");
    const idx = g.index;
    const at = (i: number) => {
      const k = idx ? idx.getX(i) : i;
      v.set(p.getX(k), p.getY(k) * squash, p.getZ(k)).applyAxisAngle(UP, spin);
      return v.clone().add(center);
    };
    const n = idx ? idx.count : p.count;
    for (let i = 0; i < n; i += 3) this.tri(at(i), at(i + 1), at(i + 2), color);
    g.dispose();
  }

  leaf(base: THREE.Vector3, dir: THREE.Vector3, side: THREE.Vector3, len: number, width: number, color: THREE.Color, fold = 0.25, droop = 0) {
    const d = dir.clone().normalize();
    const sd = side.clone().addScaledVector(d, -side.dot(d)).normalize();
    const n = new THREE.Vector3().crossVectors(d, sd);
    const mid = base.clone().addScaledVector(d, len * 0.45).addScaledVector(n, len * fold * 0.3);
    const tip = base.clone().addScaledVector(d, len).addScaledVector(UP, -droop * len);
    const l = mid.clone().addScaledVector(sd, width * 0.5).addScaledVector(n, -width * fold * 0.3);
    const r = mid.clone().addScaledVector(sd, -width * 0.5).addScaledVector(n, -width * fold * 0.3);
    const dark = color.clone().multiplyScalar(0.82);
    this.tri(base, l, mid, color);
    this.tri(mid, l, tip, color);
    this.tri(base, mid, r, dark);
    this.tri(mid, tip, r, dark);
  }

  cone(apex: THREE.Vector3, base: THREE.Vector3, r: number, sides: number, color: THREE.Color, inner?: THREE.Color) {
    const axis = w.subVectors(base, apex).normalize();
    const ref = Math.abs(axis.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : UP;
    const u = new THREE.Vector3().crossVectors(axis, ref).normalize();
    const s = new THREE.Vector3().crossVectors(axis, u);
    for (let i = 0; i < sides; i++) {
      const t0 = (i / sides) * Math.PI * 2;
      const t1 = ((i + 1) / sides) * Math.PI * 2;
      const a = base.clone().addScaledVector(u, Math.cos(t0) * r).addScaledVector(s, Math.sin(t0) * r);
      const b = base.clone().addScaledVector(u, Math.cos(t1) * r).addScaledVector(s, Math.sin(t1) * r);
      this.tri(apex, a, b, color);
      if (inner) this.tri(apex, b, a, inner);
    }
  }

  box(min: THREE.Vector3, max: THREE.Vector3, color: THREE.Color, top?: THREE.Color) {
    const [x0, y0, z0] = [min.x, min.y, min.z];
    const [x1, y1, z1] = [max.x, max.y, max.z];
    const p = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const side = color.clone().multiplyScalar(0.86);
    this.quad(p(x0, y1, z0), p(x0, y1, z1), p(x1, y1, z1), p(x1, y1, z0), top ?? color);
    this.quad(p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1), side);
    this.quad(p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1), color);
    this.quad(p(x1, y0, z0), p(x0, y0, z0), p(x0, y1, z0), p(x1, y1, z0), side);
    this.quad(p(x1, y0, z1), p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), color);
    this.quad(p(x0, y0, z0), p(x0, y0, z1), p(x0, y1, z1), p(x0, y1, z0), side);
  }

  geometry(into?: THREE.BufferGeometry) {
    const g = into ?? new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

export const hsl = (h: number, s: number, l: number) => new THREE.Color().setHSL(((h % 1) + 1) % 1, s, l);

export function materials() {
  const solid = toon("#ffffff", { vertexColors: true });
  solid.side = THREE.DoubleSide;
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const glass = new THREE.MeshBasicMaterial({ color: "#a8f0dd", transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide });
  const water = new THREE.MeshBasicMaterial({ color: "#2fc6b3", transparent: true, opacity: 0.55, depthWrite: false });
  const hidden = new THREE.MeshBasicMaterial({ visible: false });
  return { solid, glow, glass, water, hidden, all: [solid, glow, glass, water, hidden] };
}

export type Materials = ReturnType<typeof materials>;

export function seeded(seed: number) {
  let s = seed | 0 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    if (s <= 0) s += 2147483646;
    return s / 2147483647;
  };
}
