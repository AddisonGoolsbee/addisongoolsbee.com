import { Vector3, type BufferGeometry, type Matrix4 } from "three";
import { triangleHull } from "./hull";
import type { WorldHull } from "./collide";

export class TriMesh {
  readonly positions: Float32Array;
  readonly indices: Uint32Array;
  readonly normals: Float32Array;
  readonly cell: number;
  readonly friction: number;
  readonly restitution: number;
  readonly min = new Vector3(Infinity, Infinity, Infinity);
  readonly max = new Vector3(-Infinity, -Infinity, -Infinity);
  private readonly grid = new Map<string, number[]>();
  private readonly marks: Uint32Array;
  private mark = 0;

  constructor(positions: Float32Array, indices: Uint32Array, opts: { cell?: number; friction?: number; restitution?: number } = {}) {
    this.positions = positions;
    this.indices = indices;
    this.cell = opts.cell ?? 2;
    this.friction = opts.friction ?? 0.8;
    this.restitution = opts.restitution ?? 0.15;
    const count = indices.length / 3;
    this.normals = new Float32Array(count * 3);
    this.marks = new Uint32Array(count);
    const a = new Vector3();
    const b = new Vector3();
    const c = new Vector3();
    const lo = new Vector3();
    const hi = new Vector3();
    for (let t = 0; t < count; t++) {
      this.vertex(t, 0, a);
      this.vertex(t, 1, b);
      this.vertex(t, 2, c);
      const n = new Vector3().subVectors(b, a).cross(new Vector3().subVectors(c, a)).normalize();
      this.normals.set([n.x, n.y, n.z], t * 3);
      lo.copy(a).min(b).min(c);
      hi.copy(a).max(b).max(c);
      this.min.min(lo);
      this.max.max(hi);
      this.cells(lo, hi, (key) => {
        const list = this.grid.get(key);
        if (list) list.push(t);
        else this.grid.set(key, [t]);
      });
    }
  }

  vertex(t: number, k: number, out: Vector3) {
    const i = this.indices[t * 3 + k] * 3;
    return out.set(this.positions[i], this.positions[i + 1], this.positions[i + 2]);
  }

  normal(t: number, out: Vector3) {
    return out.set(this.normals[t * 3], this.normals[t * 3 + 1], this.normals[t * 3 + 2]);
  }

  private cells(lo: Vector3, hi: Vector3, visit: (key: string) => void) {
    const s = this.cell;
    for (let x = Math.floor(lo.x / s); x <= Math.floor(hi.x / s); x++)
      for (let y = Math.floor(lo.y / s); y <= Math.floor(hi.y / s); y++)
        for (let z = Math.floor(lo.z / s); z <= Math.floor(hi.z / s); z++) visit(`${x},${y},${z}`);
  }

  query(lo: Vector3, hi: Vector3, visit: (t: number) => void) {
    if (lo.x > this.max.x || lo.y > this.max.y || lo.z > this.max.z) return;
    if (hi.x < this.min.x || hi.y < this.min.y || hi.z < this.min.z) return;
    const mark = ++this.mark;
    this.cells(lo, hi, (key) => {
      const list = this.grid.get(key);
      if (!list) return;
      for (const t of list) {
        if (this.marks[t] === mark) continue;
        this.marks[t] = mark;
        visit(t);
      }
    });
  }

  raycast(origin: Vector3, dir: Vector3, max: number) {
    let best: { distance: number; point: Vector3; normal: Vector3; triangle: number } | null = null;
    const step = this.cell;
    const steps = Math.max(1, Math.ceil(max / step));
    const a = new Vector3();
    const b = new Vector3();
    const c = new Vector3();
    const n = new Vector3();
    const lo = new Vector3();
    const hi = new Vector3();
    for (let i = 0; i < steps && !best; i++) {
      lo.copy(origin).addScaledVector(dir, (i * max) / steps);
      hi.copy(origin).addScaledVector(dir, Math.min(max, ((i + 1) * max) / steps));
      const from = lo.clone();
      lo.copy(from).min(hi);
      hi.max(from);
      this.query(lo, hi, (t) => {
        this.vertex(t, 0, a);
        this.vertex(t, 1, b);
        this.vertex(t, 2, c);
        const d = rayTriangle(origin, dir, a, b, c);
        if (d === null || d > max || (best && d >= best.distance)) return;
        this.normal(t, n);
        best = {
          distance: d,
          point: origin.clone().addScaledVector(dir, d),
          normal: n.dot(dir) > 0 ? n.clone().negate() : n.clone(),
          triangle: t,
        };
      });
    }
    return best as { distance: number; point: Vector3; normal: Vector3; triangle: number } | null;
  }

  static fromGeometry(geometry: BufferGeometry, matrix?: Matrix4, opts?: { cell?: number; friction?: number; restitution?: number }) {
    const pos = geometry.getAttribute("position");
    const positions = new Float32Array(pos.count * 3);
    const v = new Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.set(pos.getX(i), pos.getY(i), pos.getZ(i));
      if (matrix) v.applyMatrix4(matrix);
      positions.set([v.x, v.y, v.z], i * 3);
    }
    const index = geometry.getIndex();
    const indices = index ? Uint32Array.from(index.array) : Uint32Array.from({ length: pos.count }, (_, i) => i);
    return new TriMesh(positions, indices, opts);
  }

  static heightfield(
    height: (x: number, z: number) => number,
    opts: { size: number; segments: number; center?: Vector3; cell?: number; friction?: number; restitution?: number },
  ) {
    const n = opts.segments;
    const c = opts.center ?? new Vector3();
    const positions = new Float32Array((n + 1) * (n + 1) * 3);
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n; j++) {
        const x = c.x - opts.size / 2 + (opts.size * j) / n;
        const z = c.z - opts.size / 2 + (opts.size * i) / n;
        positions.set([x, c.y + height(x, z), z], (i * (n + 1) + j) * 3);
      }
    const indices = new Uint32Array(n * n * 6);
    let k = 0;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const a = i * (n + 1) + j;
        const b = a + 1;
        const d = a + n + 1;
        const e = d + 1;
        indices.set([a, d, b, b, d, e], k);
        k += 6;
      }
    return new TriMesh(positions, indices, opts);
  }
}

export function rayTriangle(o: Vector3, d: Vector3, a: Vector3, b: Vector3, c: Vector3) {
  const e1x = b.x - a.x, e1y = b.y - a.y, e1z = b.z - a.z;
  const e2x = c.x - a.x, e2y = c.y - a.y, e2z = c.z - a.z;
  const px = d.y * e2z - d.z * e2y, py = d.z * e2x - d.x * e2z, pz = d.x * e2y - d.y * e2x;
  const det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-12) return null;
  const inv = 1 / det;
  const tx = o.x - a.x, ty = o.y - a.y, tz = o.z - a.z;
  const u = (tx * px + ty * py + tz * pz) * inv;
  if (u < 0 || u > 1) return null;
  const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
  const v = (d.x * qx + d.y * qy + d.z * qz) * inv;
  if (v < 0 || u + v > 1) return null;
  const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
  return t >= 0 ? t : null;
}

export function triangleScratch() {
  const verts = [new Vector3(), new Vector3(), new Vector3()];
  const hull = triangleHull(new Vector3(1, 0, 0), new Vector3(0, 0, 1), new Vector3(0, 0, 0));
  const normals = [new Vector3(), new Vector3()];
  const offsets = [0, 0];
  const center = new Vector3();
  const world: WorldHull = { hull, verts, normals, offsets, center, faceLimit: 1 };
  return {
    world,
    load(mesh: TriMesh, t: number) {
      mesh.vertex(t, 0, verts[0]);
      mesh.vertex(t, 1, verts[1]);
      mesh.vertex(t, 2, verts[2]);
      mesh.normal(t, normals[0]);
      normals[1].copy(normals[0]).negate();
      offsets[0] = normals[0].dot(verts[0]);
      offsets[1] = -offsets[0];
      center.copy(verts[0]).add(verts[1]).add(verts[2]).divideScalar(3).addScaledVector(normals[0], -0.1);
      return world;
    },
  };
}
