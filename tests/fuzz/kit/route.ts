import "./canvas";
import { Vector3 } from "three";
import type { Target } from "../../../src/engine/interact";
import { CHARACTER } from "../../../src/engine/physics3d/controller";
import type { LookHook } from "../../../src/engine/look/bind";
import { building, playersOf } from "./capture";
import { mouse, W, H } from "./realm";
import type { Probe, Snapshot } from "./driver";

let queue: FrameRequestCallback[] = [];
let now = 1000;
window.requestAnimationFrame = (fn) => {
  queue.push(fn);
  return queue.length;
};
window.cancelAnimationFrame = () => {};

let locked: Element | null = null;
Object.defineProperty(document, "pointerLockElement", { configurable: true, get: () => locked });
HTMLElement.prototype.requestPointerLock = function (this: HTMLElement) {
  locked = this;
  document.dispatchEvent(new Event("pointerlockchange"));
  return Promise.resolve();
} as never;
document.exitPointerLock = () => {
  locked = null;
  document.dispatchEvent(new Event("pointerlockchange"));
};

export interface Mounted {
  dispose(): void;
}

export function routeProbe(id: string, mount: (o: Record<string, unknown>) => Mounted, extra: Record<string, unknown> = {}) {
  queue = [];
  locked = null;
  const root = document.createElement("div");
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  for (const el of [root, canvas]) {
    Object.defineProperty(el, "clientWidth", { value: W });
    Object.defineProperty(el, "clientHeight", { value: H });
    el.getBoundingClientRect = () => ({ left: 0, top: 0, width: W, height: H, right: W, bottom: H, x: 0, y: 0, toJSON() {} }) as DOMRect;
  }
  root.append(canvas);
  document.body.append(root);
  let status: Record<string, unknown> = {};
  const left: unknown[] = [];
  const base: Record<string, unknown> = { root, canvas, reduced: false, arrival: null, ...extra };
  const o = new Proxy(base, {
    get: (t, k) => {
      if (typeof k !== "string") return undefined;
      if (k in t) return t[k];
      if (k === "onStatus" || k === "status") return (s: Record<string, unknown>) => void (status = { ...status, ...s });
      if (/^(leave|onHandoff|onTravel|onHome|handoff)$/.test(k)) return (...a: unknown[]) => void left.push([k, ...a]);
      return () => {};
    },
    has: (t, k) => k in t || typeof k === "string",
  });
  building(id);
  const place = mount(o);
  building("");
  const hook = () => window.__look! as LookHook | undefined;
  canvas.dispatchEvent(new PointerEvent("pointerdown", { button: 0, pointerId: 9, pointerType: "mouse" }));
  window.dispatchEvent(new PointerEvent("pointerup", { button: 0, pointerId: 9, pointerType: "mouse" }));
  const tick = (dt: number) => {
    now += dt * 1000;
    const run = queue;
    queue = [];
    for (const fn of run) fn(now);
  };
  const targets = () => [] as Target[];
  const probe: Probe & { status(): Record<string, string>; left: unknown[]; place: Mounted; root: HTMLElement } = {
    left,
    place,
    root,
    tick: (dt) => tick(dt),
    key: (code, down) => window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code, key: code.replace(/^Key/, "").toLowerCase() })),
    look: (dx, dy) => hook()?.move(dx, dy),
    use: () => window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE", key: "e" })),
    act: () => {},
    state: (): Snapshot | null => {
      const p = playersOf(id)[0];
      if (!p) return null;
      return { place: id, world: p.world, body: p.body, legs: p.legs, feet: p.body.position.clone().addScaledVector(new Vector3(0, 1, 0).applyQuaternion(p.body.quaternion), -ride(p.body)) };
    },
    done: () => left.length > 0,
    status: () => status as Record<string, string>,
    targets,
    mouse: (kind, dx, dy) => mouse(canvas, kind, dx, dy),
    dispose: () => {
      place.dispose();
      root.remove();
      queue = [];
    },
  };
  return probe;
}

const ride = (b: { shape: unknown }) => ((b.shape as { half?: number }).half ?? 0) + CHARACTER.step;
