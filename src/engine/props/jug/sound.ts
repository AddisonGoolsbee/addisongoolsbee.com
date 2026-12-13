import { acquireAudio, audioHeld, sharedAudio } from "../../audio";

let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let wired: AudioContext | null = null;
let release: (() => void) | null = null;
let users = 0;
let muted = false;

const LEVEL = 0.32;

function wire(ctx: AudioContext) {
  if (wired === ctx) return;
  wired = ctx;
  master = ctx.createGain();
  master.gain.value = muted ? 0 : LEVEL;
  master.connect(ctx.destination);
  noise = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.5), ctx.sampleRate);
  const data = noise.getChannelData(0);
  let seed = 7;
  for (let i = 0; i < data.length; i++) {
    seed = (seed * 16807) % 2147483647;
    data[i] = (seed / 2147483647) * 2 - 1;
  }
}

export function acquireSound() {
  if (users++ === 0) release = acquireAudio();
}

export function releaseSound() {
  if (--users > 0) return;
  release?.();
  release = null;
  wired = master = noise = null;
}

export function setJugMuted(m: boolean) {
  muted = m;
  if (master) master.gain.setTargetAtTime(m ? 0 : LEVEL, master.context.currentTime, 0.03);
}

const live = () => {
  const ctx = sharedAudio();
  if (!ctx || muted || audioHeld() || ctx.state !== "running") return null;
  wire(ctx);
  return { ctx, master: master!, noise: noise! };
};

function envelope(c: AudioContext, peak: number, attack: number, decay: number) {
  const g = c.createGain();
  const now = c.currentTime;
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), now + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, now + attack + decay);
  return g;
}

export function clunk(speed: number, fill: number) {
  const a = live();
  if (!a) return;
  const { ctx: c, master: out } = a;
  const now = c.currentTime;
  const loud = Math.min(0.5, (speed / 7) ** 1.3);
  const air = 1 - fill;
  const body = c.createOscillator();
  body.type = "triangle";
  const pitch = 92 + 210 * air * air;
  body.frequency.setValueAtTime(pitch * 1.35, now);
  body.frequency.exponentialRampToValueAtTime(pitch, now + 0.05);
  const ring = envelope(c, loud * (0.5 + 0.5 * air), 0.004, 0.07 + 0.22 * air);
  body.connect(ring).connect(out);
  body.start(now);
  body.stop(now + 0.4);
  const tap = c.createBufferSource();
  tap.buffer = a.noise;
  const band = c.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = 700 + 1100 * air;
  band.Q.value = 3;
  const tick = envelope(c, loud * 0.45, 0.002, 0.05);
  tap.connect(band).connect(tick).connect(out);
  tap.start(now, Math.random() * 0.3, 0.08);
}

export function slosh(strength: number, fill: number) {
  const a = live();
  if (!a) return;
  const { ctx: c, master: out } = a;
  const now = c.currentTime;
  const src = c.createBufferSource();
  src.buffer = a.noise;
  const low = c.createBiquadFilter();
  low.type = "lowpass";
  low.Q.value = 6;
  low.frequency.setValueAtTime(380, now);
  low.frequency.exponentialRampToValueAtTime(900 + 500 * (1 - fill), now + 0.12);
  low.frequency.exponentialRampToValueAtTime(320, now + 0.38);
  const g = envelope(c, Math.min(0.16, strength * 0.16), 0.06, 0.34);
  src.connect(low).connect(g).connect(out);
  src.start(now, Math.random() * 0.05, 0.45);
}

export function glug(strength: number, fill: number) {
  const a = live();
  if (!a) return;
  const { ctx: c, master: out } = a;
  const now = c.currentTime;
  const osc = c.createOscillator();
  osc.type = "sine";
  const f = 150 + 170 * (1 - fill) + Math.random() * 30;
  osc.frequency.setValueAtTime(f, now);
  osc.frequency.exponentialRampToValueAtTime(f * 2.1, now + 0.07);
  const g = envelope(c, Math.min(0.14, 0.05 + strength * 0.09), 0.008, 0.08);
  osc.connect(g).connect(out);
  osc.start(now);
  osc.stop(now + 0.12);
}
