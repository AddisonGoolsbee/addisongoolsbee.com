import { DynamicDrawUsage, InstancedMesh, Matrix4, Mesh, Quaternion, Vector3, type Object3D } from "three";
import type { Body, World } from "../../physics3d";
import { acquireKit, blobMaterial, releaseKit } from "./parts";

export const SPILL = {
  drops: 220,
  dropVolume: 0.000015,
  puddles: 10,
  blobs: 5,
  thickness: 0.0035,
  maxPuddle: 1.15,
  merge: 0.55,
  dropLife: 2.6,
  blobLife: 30,
  burstAbove: 1.5,
  footprint: 0.14,
  edge: 0.75,
};

export interface Floor {
  point: Vector3;
  normal: Vector3;
  pools: boolean;
  body: Body | null;
}

export type Sink = (point: Vector3, volume: number, body: Body | null) => boolean;

interface Drop {
  p: Vector3;
  v: Vector3;
  age: number;
  size: number;
  volume: number;
  floor: Floor | null;
  source: Body | null;
}

interface Puddle {
  mesh: Mesh;
  center: Vector3;
  normal: Vector3;
  volume: number;
  r: number;
  rv: number;
  born: number;
  source: Body | null;
}

interface FreeBlob {
  mesh: Mesh;
  p: Vector3;
  v: Vector3;
  volume: number;
  age: number;
  amp: number;
  ampV: number;
  ignore: Body | null;
}

const Y = new Vector3(0, 1, 0);
const m4 = new Matrix4();
const q = new Quaternion();
const s = new Vector3();
const g = new Vector3();
const dir = new Vector3();
const size = (volume: number) => Math.min(SPILL.maxPuddle, Math.sqrt(volume / (Math.PI * SPILL.thickness)));
const foot = new Vector3();
const off = new Vector3();

export class Spill {
  readonly drops: Drop[] = [];
  readonly puddles: Puddle[] = [];
  readonly blobs: FreeBlob[] = [];
  readonly sinks = new Set<Sink>();
  private mesh: InstancedMesh;
  private off: () => void;
  private clock = 0;
  private seed = 12345;
  private kit = acquireKit();
  users = 0;

  constructor(
    readonly world: World,
    readonly scene: Object3D,
  ) {
    this.mesh = new InstancedMesh(this.kit.drop, this.kit.dropMaterial, SPILL.drops);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
    this.off = world.onStep((h) => this.step(h));
  }

  random() {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  floor(from: Vector3, down: Vector3, ignore: Body | null): Floor | null {
    const hit = this.world.raycast(from, down, 12, (b) => b !== ignore);
    if (!hit) return null;
    return { point: hit.point, normal: hit.normal.clone(), pools: !hit.body || hit.body.kind === "static", body: hit.body ?? null };
  }

  private soaked(at: Vector3, volume: number, body: Body | null) {
    for (const sink of this.sinks) if (sink(at, volume, body)) return true;
    return false;
  }

  pour(p: Vector3, v: Vector3, volume: number, floor: Floor | null, source: Body | null = null) {
    if (this.drops.length >= SPILL.drops) {
      if (floor && !this.soaked(floor.point, volume, floor.body) && floor.pools) this.pool(floor.point, floor.normal, volume, source);
      return;
    }
    this.drops.push({ p: p.clone(), v: v.clone(), age: 0, size: 0.018 + this.random() * 0.016, volume, floor, source });
  }

  release(p: Vector3, v: Vector3, volume: number, ignore: Body) {
    if (this.blobs.length >= SPILL.blobs) this.burst(this.blobs[0], 0);
    const mesh = new Mesh(this.kit.blob, blobMaterial());
    mesh.position.copy(p);
    mesh.scale.setScalar(0.001);
    this.scene.add(mesh);
    this.blobs.push({ mesh, p: p.clone(), v: v.clone(), volume, age: 0, amp: 0.25, ampV: 0, ignore });
  }

  get pooled() {
    return this.puddles.reduce((t, p) => t + p.volume, 0);
  }

  private pool(at: Vector3, normal: Vector3, volume: number, source: Body | null = null) {
    let best: Puddle | null = null;
    for (const p of this.puddles) {
      if (p.normal.dot(normal) < 0.95) continue;
      const d = p.center.distanceTo(at);
      const reach = source && p.source === source ? SPILL.footprint + 2 * size(p.volume) + 0.15 : Math.max(0.3, p.r) * SPILL.merge + 0.15;
      if (d < reach && (!best || d < best.center.distanceTo(at))) best = p;
    }
    if (!best) {
      if (this.puddles.length >= SPILL.puddles) {
        const old = this.puddles.reduce((a, b) => (a.volume < b.volume ? a : b));
        this.scene.remove(old.mesh);
        this.puddles.splice(this.puddles.indexOf(old), 1);
      }
      const mesh = new Mesh(this.kit.splat, this.kit.puddleMaterial);
      mesh.quaternion.setFromUnitVectors(Y, normal);
      mesh.rotateY(this.random() * Math.PI * 2);
      mesh.scale.setScalar(0.001);
      this.scene.add(mesh);
      best = { mesh, center: at.clone(), normal: normal.clone(), volume: 0, r: 0, rv: 0, born: this.clock, source };
      this.puddles.push(best);
    }
    const total = best.volume + volume;
    best.center.lerp(at, volume / total);
    best.volume = total;
    if (source) this.clearOf(best, source);
  }

  private clearOf(p: Puddle, source: Body) {
    const axis = dir.set(0, 1, 0).applyQuaternion(source.quaternion);
    if (axis.dot(p.normal) < 0.9) return;
    foot.copy(source.position).addScaledVector(p.normal, -off.subVectors(source.position, p.center).dot(p.normal));
    off.subVectors(p.center, foot);
    const need = SPILL.footprint + SPILL.edge * size(p.volume);
    if (off.length() >= need) return;
    if (off.lengthSq() < 1e-8) off.copy(axis).addScaledVector(p.normal, -axis.dot(p.normal));
    if (off.lengthSq() < 1e-8) off.set(1, 0, 0).addScaledVector(p.normal, -p.normal.x);
    p.center.copy(foot).addScaledVector(off.normalize(), need);
  }

  private burst(b: FreeBlob, fall: number) {
    const n = Math.min(40, Math.max(6, Math.round(b.volume / SPILL.dropVolume / 4)));
    const floor = fall > 0 ? this.floor(b.p, dir.copy(g).normalize(), b.ignore) : null;
    for (let i = 0; i < n; i++) {
      s.set(this.random() - 0.5, this.random() - 0.5, this.random() - 0.5).multiplyScalar(1.6).add(b.v);
      this.pour(b.p, s, b.volume / n, floor);
    }
    this.scene.remove(b.mesh);
    (b.mesh.material as { dispose(): void }).dispose();
    this.blobs.splice(this.blobs.indexOf(b), 1);
  }

  private step(h: number) {
    this.clock += h;
    let alive = 0;
    for (let i = 0; i < this.drops.length; i++) {
      const d = this.drops[i];
      d.age += h;
      this.world.gravityAt(d.p, g);
      d.v.addScaledVector(g, h);
      d.p.addScaledVector(d.v, h);
      const f = d.floor;
      const depth = f ? s.subVectors(d.p, f.point).dot(f.normal) : 1;
      if (f && depth <= 0 && !this.soaked(d.p.addScaledVector(f.normal, -depth), d.volume, f.body) && f.pools) this.pool(d.p, f.normal, d.volume, d.source);
      if (depth <= 0 || d.age > SPILL.dropLife) continue;
      this.drops[alive++] = d;
      const fade = Math.min(1, (SPILL.dropLife - d.age) * 3);
      const speed = d.v.length();
      q.setFromUnitVectors(Y, speed > 1e-4 ? dir.copy(d.v).divideScalar(speed) : Y);
      s.set(d.size, d.size * (1 + Math.min(1.6, speed * 0.25)), d.size).multiplyScalar(fade);
      this.mesh.setMatrixAt(alive - 1, m4.compose(d.p, q, s));
    }
    this.drops.length = alive;
    this.mesh.count = alive;
    if (alive) this.mesh.instanceMatrix.needsUpdate = true;

    for (const p of this.puddles) {
      const target = size(p.volume);
      p.rv += (-(p.r - target) * 90 - p.rv * 9) * h;
      p.r += p.rv * h;
      p.mesh.position.copy(p.center).addScaledVector(p.normal, 0.006);
      p.mesh.scale.set(Math.max(0.001, p.r), 1, Math.max(0.001, p.r));
    }

    for (const b of [...this.blobs]) {
      b.age += h;
      this.world.gravityAt(b.p, g);
      b.v.addScaledVector(g, h);
      const radius = Math.cbrt((3 * b.volume) / (4 * Math.PI));
      const speed = b.v.length();
      const hit = speed > 1e-4 ? this.world.raycast(b.p, dir.copy(b.v).divideScalar(speed), speed * h + radius, (x) => x !== b.ignore) : null;
      if (hit) {
        if (hit.body?.dynamic) hit.body.applyImpulse(s.copy(b.v).multiplyScalar(b.volume * 1000), hit.point);
        const soaked = this.soaked(hit.point, b.volume, hit.body ?? null);
        if (soaked || !hit.body || hit.body.kind === "static") {
          if (!soaked) this.pool(hit.point, hit.normal, b.volume);
          this.scene.remove(b.mesh);
          (b.mesh.material as { dispose(): void }).dispose();
          this.blobs.splice(this.blobs.indexOf(b), 1);
        } else this.burst(b, g.length());
        continue;
      }
      if (g.length() > SPILL.burstAbove || b.age > SPILL.blobLife) {
        this.burst(b, g.length());
        continue;
      }
      if (b.age > 0.4) b.ignore = null;
      b.p.addScaledVector(b.v, h);
      b.ampV += (-b.amp * 60 - b.ampV * 2.2) * h;
      b.amp += b.ampV * h;
      const grow = Math.min(1, b.age * 5);
      b.mesh.position.copy(b.p);
      b.mesh.scale.setScalar(radius * (0.35 + 0.65 * grow));
      const u = (b.mesh.material as ReturnType<typeof blobMaterial>).uniforms;
      u.uTime.value = this.clock;
      u.uAmp.value = 0.05 + Math.abs(b.amp) * 0.4;
    }
  }

  dispose() {
    this.off();
    this.scene.remove(this.mesh);
    this.mesh.dispose();
    for (const p of this.puddles) this.scene.remove(p.mesh);
    for (const b of this.blobs) {
      this.scene.remove(b.mesh);
      (b.mesh.material as { dispose(): void }).dispose();
    }
    this.drops.length = 0;
    this.puddles.length = 0;
    this.blobs.length = 0;
    releaseKit();
  }
}

const spills = new WeakMap<World, Spill>();

export function acquireSpill(world: World, scene: Object3D) {
  let s = spills.get(world);
  if (!s) {
    s = new Spill(world, scene);
    spills.set(world, s);
  }
  s.users++;
  return s;
}

export function onSoak(world: World, scene: Object3D, sink: Sink) {
  const s = acquireSpill(world, scene);
  s.sinks.add(sink);
  return () => {
    s.sinks.delete(sink);
    releaseSpill(world);
  };
}

export function releaseSpill(world: World) {
  const s = spills.get(world);
  if (!s || --s.users > 0) return;
  s.dispose();
  spills.delete(world);
}
