import type { Object3D } from "three";
import { Mesh } from "three";
import type { Target } from "../../../src/engine/interact";
import { pocket } from "../../../src/pocket";
import { heard } from "./canvas";
import { DT } from "./driver";
import type { realmProbe } from "./realm";

type Probe = ReturnType<typeof realmProbe>;

const top = (o: Object3D) => {
  let a = o;
  while (a.parent) a = a.parent;
  return a;
};

const r3 = (n: number) => Math.round(n * 1000) / 1000;

function snapshot(p: Probe) {
  const out = new Map<string, string>();
  const roots = new Set(p.targets!().map((t) => top(t.object)));
  let i = 0;
  for (const root of roots)
    root.traverse((o) => {
      const m = o instanceof Mesh ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      const look = m.map((x) => [x.color?.getHex?.(), x.emissive?.getHex?.(), r3(x.emissiveIntensity ?? 0), r3(x.opacity ?? 1), x.visible].join(","));
      out.set(`o${i++}:${o.name}`, [o.visible, ...o.position.toArray().map(r3), ...o.quaternion.toArray().map(r3), ...o.scale.toArray().map(r3), ...look].join(" "));
    });
  for (const [k, v] of Object.entries(p.status!())) out.set(`status:${k}`, String(v));
  for (const t of p.targets!()) out.set(`target:${t.id}`, `${typeof t.label === "function" ? t.label() : t.label} ${t.enabled?.() ?? true}`);
  out.set("pocket", JSON.stringify([pocket.items(), pocket.discovered(), pocket.held()]));
  out.set("sound", String(heard.starts));
  return out;
}

const changed = (a: Map<string, string>, b: Map<string, string>) => [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k));

export interface Pressed {
  id: string;
  enabled: boolean;
  changes: string[];
}

const frames = (p: Probe, n: number) => {
  for (let i = 0; i < n; i++) p.tick(DT, false);
};

export function pressAll(p: Probe, pick: (t: Target) => boolean, o: { force?: boolean; drop?: string; near?: (t: Target) => void } = {}): Pressed[] {
  const out: Pressed[] = [];
  const done = new Set<string>();
  for (;;) {
    const t = p.targets!().find((x) => pick(x) && !done.has(x.id));
    if (!t) return out;
    done.add(t.id);
    if (!o.force && t.enabled && !t.enabled()) {
      out.push({ id: t.id, enabled: false, changes: [] });
      continue;
    }
    o.near?.(t);
    frames(p, 20);
    const s1 = snapshot(p);
    const noise = new Set<string>();
    for (let i = 0; i < 30; i++) {
      p.tick(DT, false);
      changed(s1, snapshot(p)).forEach((k) => noise.add(k));
    }
    const s2 = snapshot(p);
    if (t.act) t.act();
    else if (t.grip) {
      t.grip.start?.(t.object.getWorldPosition(t.object.position.clone()));
      for (let i = 0; i < 20; i++) {
        t.grip.move(0.12);
        p.tick(DT, false);
      }
      t.grip.end?.(false);
    }
    const seen = new Set<string>();
    for (let i = 0; i < 30; i++) {
      p.tick(DT, false);
      changed(s2, snapshot(p)).forEach((k) => seen.add(k));
    }
    out.push({ id: t.id, enabled: true, changes: [...seen].filter((k) => !noise.has(k)) });
    p.key(o.drop ?? "KeyQ", true);
    p.tick(DT, false);
    p.key(o.drop ?? "KeyQ", false);
  }
}
