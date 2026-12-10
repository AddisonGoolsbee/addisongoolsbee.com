import * as THREE from "three";
import type { Interact } from "../../engine/interact";

export interface Target {
  id: string;
  label(): string;
  verb(): string;
  meshes: THREE.Object3D[];
  reach?: number;
  enabled?(): boolean;
  press(): void;
}

const REACH = 2.8;

export class Targets {
  readonly list: Target[] = [];
  private live = new Map<string, { text: string; off: (() => void)[] }>();

  constructor(
    private readonly interact: Interact,
    private readonly near: (t: Target) => boolean,
  ) {}

  add(t: Target) {
    this.list.push(t);
    return t;
  }

  remove(t: Target) {
    this.list.splice(this.list.indexOf(t), 1);
    this.drop(t.id);
  }

  private drop(id: string) {
    this.live.get(id)?.off.forEach((f) => f());
    this.live.delete(id);
  }

  sync() {
    for (const t of this.list) {
      const on = this.near(t) && t.enabled?.() !== false && t.meshes.some((m) => m.visible);
      const text = on ? `${t.verb()}\u0000${t.label()}` : "";
      const was = this.live.get(t.id);
      if (was?.text === text) continue;
      this.drop(t.id);
      if (!on) continue;
      const off = t.meshes.map((object, i) =>
        this.interact.register({ id: i ? `${t.id}:${i}` : t.id, label: t.label(), verb: t.verb(), object, reach: t.reach ?? REACH, act: () => t.press() }),
      );
      this.live.set(t.id, { text, off });
    }
  }

  dispose() {
    for (const id of [...this.live.keys()]) this.drop(id);
  }
}
