import { BoxGeometry, BufferAttribute, BufferGeometry, Color, Group, Matrix4, Mesh, MeshBasicMaterial, Quaternion, Vector3, type Material } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { box, convex, type Body, type World } from "../../engine/physics3d";
import { color, hash, toon, withOutline } from "../../engine/style";

export class Space {
  readonly inv: Matrix4;
  readonly q = new Quaternion();

  constructor(readonly m: Matrix4) {
    this.inv = m.clone().invert();
    m.decompose(new Vector3(), this.q, new Vector3());
  }

  point(v: Vector3, out = new Vector3()) {
    return out.copy(v).applyMatrix4(this.m);
  }

  local(v: Vector3, out = new Vector3()) {
    return out.copy(v).applyMatrix4(this.inv);
  }

  dir(v: Vector3, out = new Vector3()) {
    return out.copy(v).applyQuaternion(this.q);
  }

  localDir(v: Vector3, out = new Vector3()) {
    return out.copy(v).applyQuaternion(this.q.clone().invert());
  }

  turn(q: Quaternion) {
    return this.q.clone().multiply(q);
  }
}

export type V3 = [number, number, number];

export interface Lamp {
  at: Vector3;
  tint: string;
  power: number;
  radius: number;
}

export type Light = (p: Vector3, n: Vector3, out: Color) => Color;

export function bakedLight(lamps: Lamp[]): Light {
  const tints = lamps.map((l) => color(l.tint));
  const d = new Vector3();
  return (p, n, out) => {
    const amb = 0.5 + 0.14 * n.y;
    out.setRGB(amb, amb, amb * 1.06);
    lamps.forEach((l, i) => {
      d.subVectors(l.at, p);
      const r = d.length();
      if (r >= l.radius) return;
      const fall = (1 - r / l.radius) ** 2;
      const face = Math.max(0, (n.dot(d) / Math.max(r, 1e-3) + 0.15) / 1.15);
      out.r += tints[i].r * l.power * fall * face;
      out.g += tints[i].g * l.power * fall * face;
      out.b += tints[i].b * l.power * fall * face;
    });
    out.r = Math.min(out.r, 1.4);
    out.g = Math.min(out.g, 1.4);
    out.b = Math.min(out.b, 1.4);
    return out;
  };
}

const SEG = 1.6;
const CHUNK = 2500;
const segments = (n: number) => Math.max(1, Math.min(12, Math.ceil(n / SEG)));

export class Kit {
  readonly bodies: Body[] = [];
  private parts = new Map<boolean, BufferGeometry[]>();
  private materials = new Map<string, Material>();

  constructor(
    readonly space: Space,
    readonly world: World,
    readonly light?: Light,
  ) {}

  material(tint: string) {
    let m = this.materials.get(tint);
    if (!m) this.materials.set(tint, (m = this.light ? new MeshBasicMaterial({ color: color(tint) }) : toon(tint)));
    return m;
  }

  bake(geometry: BufferGeometry, tint?: string, jitter = 0.05) {
    const pos = geometry.getAttribute("position");
    const old = geometry.getAttribute("color");
    const colors = new Float32Array(pos.count * 3);
    const base = new Color(tint ?? "#ffffff");
    const a = new Vector3();
    const b = new Vector3();
    const c = new Vector3();
    const n = new Vector3();
    const lit = new Color(1, 1, 1);
    for (let i = 0; i + 2 < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i);
      b.fromBufferAttribute(pos, i + 1);
      c.fromBufferAttribute(pos, i + 2);
      n.subVectors(c, b).cross(a.clone().sub(b)).normalize();
      const mid = a.clone().add(b).add(c).divideScalar(3);
      const j = 1 - jitter + 2 * jitter * hash(mid.x * 7.1, mid.y * 7.3, mid.z * 7.7);
      for (let k = 0; k < 3; k++) {
        const v = k === 0 ? a : k === 1 ? b : c;
        if (old) base.setRGB(old.getX(i + k), old.getY(i + k), old.getZ(i + k));
        if (this.light) this.light(v, n, lit);
        colors.set([base.r * lit.r * j, base.g * lit.g * j, base.b * lit.b * j], (i + k) * 3);
      }
    }
    geometry.setAttribute("color", new BufferAttribute(colors, 3));
    return geometry;
  }

  shape(geometry: BufferGeometry, tint: string, outline = true, jitter = 0.05) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    g.deleteAttribute("uv");
    g.deleteAttribute("color");
    this.bake(g, tint, jitter);
    let list = this.parts.get(outline);
    if (!list) this.parts.set(outline, (list = []));
    list.push(g);
  }

  block(size: V3, at: V3, tint: string | null, o: { q?: Quaternion; solid?: boolean; friction?: number; outline?: boolean } = {}) {
    if (tint) {
      const g = new BoxGeometry(...size, segments(size[0]), segments(size[1]), segments(size[2]));
      if (o.q) g.applyQuaternion(o.q);
      g.translate(...at);
      this.shape(g, tint, o.outline ?? true);
    }
    if (o.solid ?? true) return this.collider(size, at, o.q, o.friction);
    return null;
  }

  collider(size: V3, at: V3, q?: Quaternion, friction = 0.8) {
    const body = this.world.add({ shape: box(...size), kind: "static", position: this.space.point(new Vector3(...at)), quaternion: this.space.turn(q ?? new Quaternion()), friction });
    this.bodies.push(body);
    return body;
  }

  hull(points: Vector3[], friction = 0.8) {
    const c = convex(points.map((p) => this.space.point(p)));
    const body = this.world.add({ shape: c.shape, kind: "static", position: c.center, friction });
    this.bodies.push(body);
    return body;
  }

  wallX(z: number, x0: number, x1: number, y0: number, y1: number, t: number, tint: string | null, holes: Hole[] = []) {
    for (const [a, b, c, d] of cut(x0, x1, y0, y1, holes)) this.block([b - a, d - c, t], [(a + b) / 2, (c + d) / 2, z], tint);
  }

  wallZ(x: number, z0: number, z1: number, y0: number, y1: number, t: number, tint: string | null, holes: Hole[] = []) {
    for (const [a, b, c, d] of cut(z0, z1, y0, y1, holes)) this.block([t, d - c, b - a], [x, (c + d) / 2, (a + b) / 2], tint);
  }

  floor(x0: number, x1: number, z0: number, z1: number, y: number, t: number, tint: string | null, holes: Hole[] = []) {
    for (const [a, b, c, d] of cut(x0, x1, z0, z1, holes)) this.block([b - a, t, d - c], [(a + b) / 2, y - t / 2, (c + d) / 2], tint);
  }

  stairs(from: V3, dir: V3, steps: number, rise: number, run: number, width: number, tint: string) {
    const f = new Vector3(...dir).normalize();
    const q = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), f);
    for (let i = 0; i < steps; i++) {
      const h = rise * (i + 1);
      const c = new Vector3(...from).addScaledVector(f, run * (i + 0.5)).setY(from[1] + h / 2);
      this.block([width, h, run], [c.x, c.y, c.z], tint, { q });
    }
  }

  surface() {
    return this.light ? new MeshBasicMaterial({ vertexColors: true }) : toon("#ffffff", { vertexColors: true });
  }

  *build(parent: Group) {
    const surface = this.surface();
    for (const [outline, list] of this.parts) {
      while (list.length) {
        let count = 0;
        let n = 0;
        while (n < list.length && (n === 0 || count + list[n].getAttribute("position").count <= CHUNK)) count += list[n++].getAttribute("position").count;
        const chunk = list.splice(0, n);
        const merged = mergeGeometries(chunk, false);
        chunk.forEach((g) => g.dispose());
        merged.computeVertexNormals();
        const mesh = new Mesh(merged, surface);
        parent.add(outline ? withOutline(mesh) : mesh);
        yield;
      }
    }
    this.parts.clear();
  }

  dispose() {
    for (const b of this.bodies) this.world.remove(b);
    this.bodies.length = 0;
  }
}

export interface Hole {
  a: number;
  b: number;
  c: number;
  d: number;
}

export function cut(a0: number, a1: number, b0: number, b1: number, holes: Hole[]) {
  let rects: [number, number, number, number][] = [[a0, a1, b0, b1]];
  for (const h of holes) {
    const next: typeof rects = [];
    for (const [a, b, c, d] of rects) {
      if (h.a >= b || h.b <= a || h.c >= d || h.d <= c) {
        next.push([a, b, c, d]);
        continue;
      }
      if (h.a > a) next.push([a, h.a, c, d]);
      if (h.b < b) next.push([h.b, b, c, d]);
      const l = Math.max(a, h.a);
      const r = Math.min(b, h.b);
      if (h.c > c) next.push([l, r, c, h.c]);
      if (h.d < d) next.push([l, r, h.d, d]);
    }
    rects = next;
  }
  return rects.filter(([a, b, c, d]) => b - a > 1e-3 && d - c > 1e-3);
}
