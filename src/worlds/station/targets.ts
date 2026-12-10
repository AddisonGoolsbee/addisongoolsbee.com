import type * as THREE from "three";
import type { Grip, Interact } from "../../engine/interact";

export interface Target {
  id: string;
  label(): string;
  meshes: THREE.Object3D[];
  reach?: number;
  enabled?(): boolean;
  press?(): void;
  grip?: Grip;
}

export const REACH = 2.5;

export class Targets {
  readonly list: Target[] = [];
  private offs = new Map<Target, (() => void)[]>();

  constructor(
    private readonly interact: Interact,
    private readonly near: (t: Target) => boolean,
  ) {}

  add(t: Target) {
    this.list.push(t);
    const live = () => t.enabled?.() !== false && t.meshes.some((m) => m.visible) && this.near(t);
    this.offs.set(
      t,
      t.meshes.map((object, i) =>
        this.interact.register({ id: i ? `${t.id}:${i}` : t.id, label: () => t.label(), object, reach: t.reach, enabled: live, act: t.press && (() => t.press!()), grip: t.grip }),
      ),
    );
    return t;
  }

  remove(t: Target) {
    this.list.splice(this.list.indexOf(t), 1);
    this.offs.get(t)?.forEach((f) => f());
    this.offs.delete(t);
  }

  dispose() {
    for (const offs of this.offs.values()) offs.forEach((f) => f());
    this.offs.clear();
  }
}
