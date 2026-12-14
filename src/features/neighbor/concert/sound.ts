import { quantumStart } from "../../../engine/audio/oscillator";
import { play, type Build } from "../../../engine/sound";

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

function snap(ctx: BaseAudioContext, out: AudioNode, at: number, type: BiquadFilterType, freq: number, q: number, peak: number, decay: number) {
  const src = ctx.createBufferSource();
  src.buffer = noiseOf(ctx);
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(peak, at + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
  src.connect(f).connect(g).connect(out);
  src.start(at, Math.random() * 0.5);
  src.stop(at + decay + 0.02);
  return at + decay + 0.02;
}

function body(ctx: BaseAudioContext, out: AudioNode, at: number, from: number, to: number, peak: number, dur: number, type: OscillatorType = "sine") {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = from;
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(to, at + dur);
  const g = ctx.createGain();
  g.gain.value = 0;
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(peak, at + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(out);
  o.start(quantumStart(ctx, at));
  o.stop(at + dur + 0.02);
  return at + dur + 0.02;
}

const hit: Build = (ctx, out, at) =>
  Math.max(snap(ctx, out, at, "bandpass", 1250 + Math.random() * 200, 1.1, 0.9, 0.09), snap(ctx, out, at + 0.006, "bandpass", 2300, 1.6, 0.4, 0.05), body(ctx, out, at, 210, 120, 0.22, 0.05));

const pat: Build = (ctx, out, at) => Math.max(snap(ctx, out, at, "lowpass", 700, 0.7, 0.45, 0.07), body(ctx, out, at, 160, 100, 0.14, 0.05));

const his: Build = (ctx, out, at) =>
  Math.max(
    snap(ctx, out, at, "bandpass", 950, 1.4, 1.1, 0.11),
    snap(ctx, out, at + 0.01, "bandpass", 1700, 2.2, 0.41, 0.06),
    body(ctx, out, at, 320, 260, 0.17, 0.12, "triangle"),
  );

export const clapHit = () => play("concert.clap", hit);
export const clapMiss = () => play("concert.pat", pat);
export const hisClap = () => play("concert.his-clap", his);
