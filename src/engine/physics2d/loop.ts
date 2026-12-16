import type { Stage } from "./stage";

type Tick = (dt: number) => boolean | void;
type Member = (stage: Stage) => (() => void) | void;

let shared: Promise<Stage> | null = null;
let stage: Stage | null = null;
const users = new Set<string>();
const ticks = new Set<Tick>();
const members = new Map<Member, (() => void) | undefined>();
const enter = (fn: Member, s: Stage) => fn(s) || undefined;
let frame = 0;
let last = 0;
let listening = false;
let ticking = false;

function tick(now: number) {
  frame = 0;
  if (document.hidden) return;
  const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
  last = now;
  ticking = true;
  let busy = false;
  const s = stage;
  if (s) {
    s.step(dt);
    busy = s === stage && (s.awake || s.busy);
  }
  for (const fn of ticks) busy = fn(dt) === true || busy;
  ticking = false;
  if (busy && !frame) frame = requestAnimationFrame(tick);
}

function onVisibility() {
  if (document.hidden) {
    cancelAnimationFrame(frame);
    frame = 0;
  } else wakeStage();
}

function onResize() {
  stage?.bounds(window.innerWidth, window.innerHeight);
  wakeStage();
}

function listen(on: boolean) {
  if (on === listening) return;
  listening = on;
  const method = on ? "addEventListener" : "removeEventListener";
  window[method]("resize", onResize);
  document[method]("visibilitychange", onVisibility);
}

function settle() {
  listen(!!stage || ticks.size > 0);
  if (stage || ticks.size) return;
  cancelAnimationFrame(frame);
  frame = 0;
}

export function wakeStage() {
  if (frame || document.hidden || (!stage && !ticks.size)) return;
  if (!ticking) last = 0;
  frame = requestAnimationFrame(tick);
}

export function onTick(fn: Tick) {
  ticks.add(fn);
  settle();
  wakeStage();
  return () => {
    ticks.delete(fn);
    settle();
  };
}

export function joinStage(fn: Member) {
  members.set(fn, stage ? enter(fn, stage) : undefined);
  wakeStage();
  return () => {
    if (!members.has(fn)) return;
    members.get(fn)?.();
    members.delete(fn);
  };
}

export async function acquireStage(owner: string) {
  users.add(owner);
  if (!shared) {
    const pending: Promise<Stage> = Promise.all([import("matter-js"), import("./stage")]).then(([m, { createStage }]) => {
      const made = createStage(m.default);
      if (shared !== pending) return made;
      stage = made;
      stage.bounds(window.innerWidth, window.innerHeight);
      settle();
      for (const fn of members.keys()) members.set(fn, enter(fn, made));
      return made;
    });
    shared = pending;
  }
  const s = await shared;
  wakeStage();
  return s;
}

export function releaseStage(owner: string) {
  if (!users.delete(owner)) return;
  stage?.removeOwner(owner);
  if (users.size) return;
  for (const [fn, leave] of members) {
    leave?.();
    members.set(fn, undefined);
  }
  stage?.clear();
  stage = null;
  shared = null;
  settle();
}
