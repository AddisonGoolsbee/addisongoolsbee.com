import { createSignal } from "solid-js";

export const MUTE_KEY = "sound:muted";
const FADE = 0.025;

export interface SiteAudio extends AudioContext {
  readonly ui: GainNode;
  readonly master: GainNode;
  readonly world: GainNode;
}

const [muted, setMutedSignal] = createSignal(localStorage.getItem(MUTE_KEY) === "1");
const [unlocked, setUnlocked] = createSignal(false);
export { muted, unlocked };

let ctx: SiteAudio | null = null;
let world: GainNode | null = null;
let holds = 0;
let hiding: ReturnType<typeof setTimeout> | undefined;
const followers = new Set<{ ctx: AudioContext; gain: GainNode }>();

const fade = (g: GainNode, to: number) => g.gain.setTargetAtTime(to, g.context.currentTime, FADE);

function newWorld(c: AudioContext, master: GainNode) {
  const g = c.createGain();
  g.gain.value = holds ? 0 : 1;
  g.connect(master);
  return g;
}

function make(): SiteAudio {
  const c = new AudioContext({ latencyHint: "interactive" });
  const out = c.destination;
  const limiter = c.createDynamicsCompressor();
  limiter.threshold.value = -8;
  limiter.knee.value = 6;
  limiter.ratio.value = 10;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.15;
  const master = c.createGain();
  master.gain.value = muted() ? 0 : 1;
  master.connect(limiter).connect(out);
  const ui = c.createGain();
  ui.connect(master);
  world = newWorld(c, master);
  Object.defineProperties(c, {
    destination: { configurable: true, get: () => world },
    world: { configurable: true, get: () => world },
    ui: { value: ui },
    master: { value: master },
  });
  return c as SiteAudio;
}

export const siteAudio = () => ctx;

function sync() {
  if (!ctx) return;
  clearTimeout(hiding);
  if (document.hidden) {
    fade(ctx.master, 0);
    const c = ctx;
    hiding = setTimeout(() => void c.suspend(), 120);
    return;
  }
  if (ctx.state !== "running") void ctx.resume();
  fade(ctx.master, muted() ? 0 : 1);
}

export function unlockAudio() {
  if (!ctx) {
    ctx = make();
    document.addEventListener("visibilitychange", sync);
    setUnlocked(true);
  }
  if (document.hidden || ctx.state === "running") return ctx;
  sync();
  return ctx;
}

export function setMuted(m: boolean) {
  setMutedSignal(m);
  localStorage.setItem(MUTE_KEY, m ? "1" : "0");
  if (ctx && !document.hidden) fade(ctx.master, m ? 0 : 1);
  for (const f of followers) {
    if (f.ctx.state === "closed") followers.delete(f);
    else fade(f.gain, m ? 0 : 1);
  }
}

export const audioHeld = () => holds > 0;

export function holdWorld() {
  holds++;
  if (holds === 1 && world) fade(world, 0);
  let done = false;
  return () => {
    if (done) return;
    done = true;
    holds--;
    if (holds === 0 && world) fade(world, 1);
  };
}

export function freshWorld() {
  if (!ctx || !world) return;
  const old = world;
  fade(old, 0);
  setTimeout(() => old.disconnect(), 200);
  world = newWorld(ctx, ctx.master);
}

export function followMute(c: AudioContext): AudioNode {
  const gain = c.createGain();
  gain.gain.value = muted() ? 0 : 1;
  gain.connect(c.destination);
  const f = { ctx: c, gain };
  followers.add(f);
  c.addEventListener("statechange", () => c.state === "closed" && followers.delete(f));
  return gain;
}
