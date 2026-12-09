import * as THREE from "three";

export interface Handle {
  drag?(dx: number, dy: number, x: number, y: number): void;
  hold?(dt: number): void;
  release?(): void;
}

export interface Target {
  id: string;
  label(): string;
  verb(): string;
  meshes: THREE.Object3D[];
  reach?: number;
  enabled?(): boolean;
  press(): Handle | null;
}

export interface Hover {
  target: Target;
  distance: number;
  point: THREE.Vector3;
}

export class Targets {
  readonly list: Target[] = [];
  private ray = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private owner = new Map<THREE.Object3D, Target>();

  add(t: Target) {
    this.list.push(t);
    for (const m of t.meshes) m.traverse((o) => this.owner.set(o, t));
    return t;
  }

  pick(camera: THREE.Camera, x: number, y: number, w: number, h: number, blockers: THREE.Object3D[]): Hover | null {
    this.ndc.set((x / w) * 2 - 1, -(y / h) * 2 + 1);
    this.ray.setFromCamera(this.ndc, camera);
    this.ray.far = 6;
    const candidates = this.list.filter((t) => t.enabled?.() !== false && t.meshes.some((m) => m.visible));
    const hits = this.ray.intersectObjects([...candidates.flatMap((t) => t.meshes), ...blockers.filter((b) => b.visible)], true);
    for (const hit of hits) {
      let o: THREE.Object3D | null = hit.object;
      let target: Target | undefined;
      while (o && !target) {
        target = this.owner.get(o);
        o = o.parent;
      }
      if (!target) return null;
      if (!candidates.includes(target)) continue;
      if (hit.distance > (target.reach ?? 2.8)) return null;
      return { target, distance: hit.distance, point: hit.point.clone() };
    }
    return null;
  }
}
