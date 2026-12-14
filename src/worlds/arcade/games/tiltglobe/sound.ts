import { quantumStart } from "../../../../engine/audio/oscillator";
import { play, sfx } from "../../../../engine/sound";
import type { Ev } from "./sim";

const noises = new WeakMap<BaseAudioContext, AudioBuffer>();

function noise(ctx: BaseAudioContext) {
  let b = noises.get(ctx);
  if (b) return b;
  b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  noises.set(ctx, b);
  return b;
}

function env(ctx: BaseAudioContext, out: AudioNode, t: number, peak: number, attack: number, decay: number) {
  const g = ctx.createGain();
  g.gain.value = 0;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(out);
  return g;
}

function tone(ctx: BaseAudioContext, out: AudioNode, t: number, type: OscillatorType, f0: number, f1: number, gain: number, dur: number) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = f0;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  o.connect(env(ctx, out, t, gain, 0.004, dur));
  o.start(quantumStart(ctx, t));
  o.stop(t + dur + 0.05);
  return t + dur + 0.05;
}

function hiss(ctx: BaseAudioContext, out: AudioNode, t: number, type: BiquadFilterType, freq: number, q: number, gain: number, dur: number, to = freq) {
  const s = ctx.createBufferSource();
  s.buffer = noise(ctx);
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  if (to !== freq) f.frequency.exponentialRampToValueAtTime(to, t + dur);
  f.Q.value = q;
  s.connect(f);
  f.connect(env(ctx, out, t, gain, 0.01, dur));
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + 0.05);
  return t + dur + 0.05;
}

export function roll(speed: number) {
  const k = Math.min(1, speed / 3);
  play("tiltglobe.roll", (ctx, out, at) => hiss(ctx, out, at, "bandpass", 260 + 520 * k, 1.4, 0.015 + 0.05 * k, 0.11));
}

const CHIME = [659.25, 783.99, 880, 987.77, 1046.5, 1174.66, 1318.51];

export function voice(e: Ev) {
  switch (e.kind) {
    case "hit": {
      const k = Math.min(1, e.speed / 4);
      play("tiltglobe.hit", (ctx, out, at) => tone(ctx, out, at, "triangle", e.rod ? 1240 : 520, e.rod ? 900 : 300, 0.05 + 0.12 * k, 0.07));
      break;
    }
    case "gate": {
      const f = CHIME[(e.k - 1) % CHIME.length];
      play("tiltglobe.gate", (ctx, out, at) => {
        tone(ctx, out, at, "sine", f, f, 0.16, 0.35);
        tone(ctx, out, at + 0.09, "sine", f * 1.5, f * 1.5, 0.12, 0.5);
        return hiss(ctx, out, at, "highpass", 5000, 0.7, 0.03, 0.4);
      });
      break;
    }
    case "finish":
      sfx("arcade.win");
      play("tiltglobe.finish", (ctx, out, at) => {
        let end = at;
        [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => (end = tone(ctx, out, at + i * 0.11, "sine", f, f, 0.14, 0.6)));
        return end;
      });
      break;
    case "fall":
      play("tiltglobe.fall", (ctx, out, at) => {
        hiss(ctx, out, at, "bandpass", 1800, 2, 0.08, 0.35, 240);
        return tone(ctx, out, at + 0.05, "sine", 330, 140, 0.1, 0.3);
      });
      break;
    case "back":
      play("tiltglobe.back", (ctx, out, at) => tone(ctx, out, at, "sine", 440, 660, 0.08, 0.18));
      break;
    case "tip":
      play("tiltglobe.tip", (ctx, out, at) => {
        hiss(ctx, out, at, "lowpass", 700, 0.8, 0.12, 0.09);
        return tone(ctx, out, at, "square", 180, 120, 0.04, 0.08);
      });
      break;
  }
}

export const start = () => sfx("arcade.start");
export const pick = () => sfx("arcade.move");
