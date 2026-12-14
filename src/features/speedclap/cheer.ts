import { quantumStart } from "../../engine/audio/oscillator";
import { play, type Build } from "../../engine/sound";

const noises = new WeakMap<BaseAudioContext, AudioBuffer>();

function noiseOf(ctx: BaseAudioContext) {
  let b = noises.get(ctx);
  if (b) return b;
  b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  noises.set(ctx, b);
  return b;
}

function burst(ctx: BaseAudioContext, out: AudioNode, at: number, freq: number, q: number, peak: number, attack: number, hold: number, release: number) {
  const src = ctx.createBufferSource();
  src.buffer = noiseOf(ctx);
  src.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = freq;
  band.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(peak, at + attack);
  g.gain.setValueAtTime(peak, at + attack + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + hold + release);
  src.connect(band).connect(g).connect(out);
  const end = at + attack + hold + release + 0.02;
  src.start(at, Math.random() * 0.8);
  src.stop(end);
  return end;
}

export const CHEER_BEAT_MS = 450;

const crowd: Build = (ctx, out, at) => {
  let end = burst(ctx, out, at, 700 + Math.random() * 500, 0.5, 0.035, 0.2, 0.35, 0.35);
  for (let k = 0; k < 7; k++) end = Math.max(end, burst(ctx, out, at + Math.random() * 0.45, 1300 + Math.random() * 900, 1.4, 0.05 + Math.random() * 0.05, 0.002, 0.004, 0.03 + Math.random() * 0.03));
  return end;
};

const woo: Build = (ctx, out, at) => {
  const o = ctx.createOscillator();
  o.type = "triangle";
  const from = 520 + Math.random() * 180;
  o.frequency.value = from;
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(from * 1.9, at + 0.28);
  o.frequency.exponentialRampToValueAtTime(from * 1.6, at + 0.6);
  const g = ctx.createGain();
  g.gain.value = 0;
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(0.018, at + 0.08);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.62);
  o.connect(g).connect(out);
  o.start(quantumStart(ctx, at));
  o.stop(at + 0.65);
  return at + 0.65;
};

export function cheerBeat() {
  play("speedclap.crowd", crowd);
  if (Math.random() < 0.3) play("speedclap.woo", woo);
}
