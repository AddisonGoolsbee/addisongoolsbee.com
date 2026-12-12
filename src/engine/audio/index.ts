const GESTURES = ["pointerdown", "keydown", "touchend"] as const;

let ctx: AudioContext | null = null;
let users = 0;
const holds = new Set<symbol>();

function sync() {
  if (!ctx) return;
  if (document.hidden || holds.size) void ctx.suspend();
  else void ctx.resume();
}

function unlock() {
  ctx ??= new AudioContext();
  sync();
}

export function acquireAudio(o: { activation?: boolean } = {}) {
  if (users++ === 0) {
    for (const g of GESTURES) window.addEventListener(g, unlock, { capture: true, passive: true });
    document.addEventListener("visibilitychange", sync);
  }
  if (o.activation && navigator.userActivation?.isActive) unlock();
  let done = false;
  return () => {
    if (done) return;
    done = true;
    if (--users > 0) return;
    for (const g of GESTURES) window.removeEventListener(g, unlock, { capture: true });
    document.removeEventListener("visibilitychange", sync);
    void ctx?.close();
    ctx = null;
  };
}

export const sharedAudio = () => ctx;

export function holdAudio() {
  const key = Symbol();
  holds.add(key);
  sync();
  return () => {
    if (!holds.delete(key)) return;
    sync();
  };
}

export function createWorldAudio(o: { activation?: boolean } = {}) {
  const release = acquireAudio(o);
  const held = new Map<string, () => void>();
  const hold = (reason: string, on: boolean) => {
    if (on && !held.has(reason)) held.set(reason, holdAudio());
    if (!on) {
      held.get(reason)?.();
      held.delete(reason);
    }
  };
  return {
    get ctx() {
      return sharedAudio();
    },
    hold,
    dispose() {
      for (const r of [...held.keys()]) hold(r, false);
      release();
    },
  };
}
