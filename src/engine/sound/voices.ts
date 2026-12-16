import { quantumStart } from "../audio/oscillator";

const noises = new WeakMap<BaseAudioContext, AudioBuffer>();

function noiseOf(ctx: BaseAudioContext) {
  let b = noises.get(ctx);
  if (b) return b;
  b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = b.getChannelData(0);
  let s = 12345;
  for (let i = 0; i < d.length; i++) {
    s = (s * 16807) % 2147483647;
    d[i] = (s / 2147483647) * 2 - 1;
  }
  noises.set(ctx, b);
  return b;
}

const QUIET = 0.0001;

function env(ctx: BaseAudioContext, out: AudioNode, t: number, peak: number, attack: number, decay: number) {
  const g = ctx.createGain();
  g.gain.value = 0;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(QUIET, t + attack + decay);
  g.gain.linearRampToValueAtTime(0, t + attack + decay + 0.01);
  g.connect(out);
  return g;
}

function osc(ctx: BaseAudioContext, type: OscillatorType, f: number, t: number, end: number, to?: number, glide = end - t) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = f;
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + glide);
  o.start(quantumStart(ctx, t));
  o.stop(end + 0.02);
  return o;
}

export interface Voices {
  ctx: BaseAudioContext;
  pluck(t: number, f: number, gain: number, decay?: number, bright?: number): number;
  bell(t: number, f: number, gain: number, decay?: number): number;
  knock(t: number, f: number, gain: number, decay?: number): number;
  glide(t: number, f0: number, f1: number, gain: number, dur: number): number;
  tick(t: number, freq: number, gain: number, dur?: number): number;
  air(t: number, from: number, to: number, gain: number, dur: number, q?: number): number;
  noise(t: number, type: BiquadFilterType, freq: number, q: number, gain: number, decay: number, to?: number): number;
  buffer(t: number, b: AudioBuffer, gain: number, rate?: number, from?: number, span?: number, fade?: number): number;
}

export function voices(ctx: BaseAudioContext, out: AudioNode): Voices {
  return {
    ctx,
    pluck(t, f, gain, decay = 0.16, bright = 0.3) {
      const end = t + 0.004 + decay;
      const g = env(ctx, out, t, gain, 0.004, decay);
      osc(ctx, "sine", f, t, end).connect(g);
      if (bright > 0) {
        const h = env(ctx, out, t, gain * bright, 0.003, decay * 0.45);
        osc(ctx, "triangle", f * 2, t, end).connect(h);
      }
      return end;
    },
    bell(t, f, gain, decay = 0.9) {
      const end = t + 0.003 + decay;
      osc(ctx, "sine", f, t, end).connect(env(ctx, out, t, gain, 0.003, decay));
      osc(ctx, "sine", f * 2.756, t, end).connect(env(ctx, out, t, gain * 0.28, 0.002, decay * 0.4));
      osc(ctx, "sine", f * 5.404, t, end).connect(env(ctx, out, t, gain * 0.1, 0.002, decay * 0.18));
      return end;
    },
    knock(t, f, gain, decay = 0.11) {
      const end = t + 0.003 + decay;
      osc(ctx, "sine", f * 1.7, t, end, f, 0.03).connect(env(ctx, out, t, gain, 0.003, decay));
      this.tick(t, Math.min(6000, f * 7), gain * 0.35, 0.018);
      return end;
    },
    glide(t, f0, f1, gain, dur) {
      const end = t + dur;
      const g = env(ctx, out, t, gain, Math.min(0.02, dur * 0.2), dur * 0.8);
      osc(ctx, "sine", f0, t, end, f1, dur * 0.7).connect(g);
      return end;
    },
    tick(t, freq, gain, dur = 0.012) {
      const src = ctx.createBufferSource();
      src.buffer = noiseOf(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = freq;
      bp.Q.value = 2.5;
      src.connect(bp).connect(env(ctx, out, t, gain, 0.001, dur));
      src.start(t, Math.random() * 0.8);
      src.stop(t + dur + 0.03);
      return t + dur + 0.01;
    },
    air(t, from, to, gain, dur, q = 1.1) {
      const src = ctx.createBufferSource();
      src.buffer = noiseOf(ctx);
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.Q.value = q;
      bp.frequency.setValueAtTime(from, t);
      bp.frequency.exponentialRampToValueAtTime(to, t + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gain, t + dur * 0.4);
      g.gain.linearRampToValueAtTime(0, t + dur);
      src.connect(bp).connect(g).connect(out);
      src.start(t, Math.random() * 0.5);
      src.stop(t + dur + 0.02);
      return t + dur;
    },
    noise(t, type, freq, q, gain, decay, to) {
      const src = ctx.createBufferSource();
      src.buffer = noiseOf(ctx);
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.Q.value = q;
      f.frequency.setValueAtTime(freq, t);
      if (to) f.frequency.exponentialRampToValueAtTime(to, t + decay);
      src.connect(f).connect(env(ctx, out, t, gain, 0.002, decay));
      src.start(t, Math.random() * 0.5);
      src.stop(t + decay + 0.03);
      return t + decay + 0.01;
    },
    buffer(t, b, gain, rate = 1, from = 0, span = b.duration - from, fade = 0) {
      const src = ctx.createBufferSource();
      src.buffer = b;
      src.playbackRate.value = rate;
      const len = span / rate;
      const rise = Math.max(0.004, fade);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gain, t + rise);
      g.gain.setValueAtTime(gain, t + Math.max(rise + 0.001, len - Math.max(0.02, fade)));
      g.gain.linearRampToValueAtTime(0, t + len);
      src.connect(g).connect(out);
      src.start(t, from, span);
      return t + len;
    },
  };
}
