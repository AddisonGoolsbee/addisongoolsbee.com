import { createStage, type Stage } from "./stage";

export { LAYERS, STAGE, createStage, mask, readRect, ParticleField } from "./stage";
export type { AddOptions, Collide, ElementBody, ElementOptions, Handle, Layer, MBody, MatterModule, Stage } from "./stage";

let shared: Promise<Stage> | null = null;
let stage: Stage | null = null;
const users = new Set<string>();
let frame = 0;
let last = 0;

function tick(now: number) {
  frame = 0;
  if (!stage || document.hidden) return;
  const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
  last = now;
  stage.step(dt);
  frame = requestAnimationFrame(tick);
}

function onVisibility() {
  if (document.hidden) {
    cancelAnimationFrame(frame);
    frame = 0;
  } else wakeStage();
}

export function wakeStage() {
  if (!stage || frame || document.hidden) return;
  last = 0;
  frame = requestAnimationFrame(tick);
}

export async function acquireStage(owner: string) {
  users.add(owner);
  if (!shared) {
    const pending: Promise<Stage> = import("matter-js").then((m) => {
      const made = createStage(m.default);
      if (shared !== pending) return made;
      stage = made;
      stage.bounds(window.innerWidth, window.innerHeight);
      window.addEventListener("resize", onResize);
      document.addEventListener("visibilitychange", onVisibility);
      return made;
    });
    shared = pending;
  }
  const s = await shared;
  wakeStage();
  return s;
}

function onResize() {
  stage?.bounds(window.innerWidth, window.innerHeight);
}

export function releaseStage(owner: string) {
  if (!users.delete(owner)) return;
  stage?.removeOwner(owner);
  if (users.size) return;
  cancelAnimationFrame(frame);
  frame = 0;
  window.removeEventListener("resize", onResize);
  document.removeEventListener("visibilitychange", onVisibility);
  stage?.clear();
  stage = null;
  shared = null;
}
