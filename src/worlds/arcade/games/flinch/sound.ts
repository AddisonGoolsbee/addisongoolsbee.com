import { quantumStart } from "../../../../engine/audio/oscillator";
import { play } from "../../../../engine/sound";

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

function hiss(ctx: BaseAudioContext, out: AudioNode, t: number, freq: number, q: number, gain: number, dur: number) {
  const s = ctx.createBufferSource();
  s.buffer = noise(ctx);
  const f = ctx.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = freq;
  f.Q.value = q;
  s.connect(f).connect(env(ctx, out, t, gain, 0.002, dur));
  s.start(t);
  s.stop(t + dur + 0.05);
  return t + dur + 0.05;
}

const NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];

export const sounds = {
  heartbeat: (urgency: number) =>
    play("flinch.beat", (ctx, out, t) => {
      tone(ctx, out, t, "sine", 90 + urgency * 30, 45, 0.16, 0.12);
      return tone(ctx, out, t + 0.15, "sine", 80 + urgency * 30, 42, 0.1, 0.1);
    }, 5),
  flare: (red: boolean) =>
    play("flinch.flare", (ctx, out, t) => {
      if (red) {
        tone(ctx, out, t, "square", 330, 300, 0.05, 0.35);
        return tone(ctx, out, t, "sawtooth", 165, 150, 0.04, 0.4);
      }
      tone(ctx, out, t, "sine", 1568, 1568, 0.12, 0.45);
      tone(ctx, out, t, "triangle", 2349, 2349, 0.05, 0.3);
      return hiss(ctx, out, t, 6000, 0.8, 0.05, 0.2);
    }, red ? 7 : -1),
  decoy: (kind: string) =>
    play("flinch.decoy", (ctx, out, t) => {
      if (kind === "crow") {
        tone(ctx, out, t, "sawtooth", 900, 600, 0.03, 0.09);
        return tone(ctx, out, t + 0.12, "sawtooth", 850, 560, 0.025, 0.08);
      }
      if (kind === "twitch") return hiss(ctx, out, t, 1800, 2, 0.065, 0.06);
      return tone(ctx, out, t, "sine", 1046.5, 1000, 0.05, 0.25);
    }, kind === "crow" ? 17 : kind === "twitch" ? 25 : 10),
  bang: (pitch: number) =>
    play("flinch.bang", (ctx, out, t) => {
      hiss(ctx, out, t, 1400 + pitch * 300, 0.7, 0.12, 0.16);
      return tone(ctx, out, t, "sine", 160, 50, 0.12, 0.18);
    }, 7),
  win: (streak: number) =>
    play("flinch.win", (ctx, out, t) => {
      const base = Math.min(streak, 4);
      let end = t;
      [0, 2, 4].forEach((n, i) => (end = tone(ctx, out, t + 0.1 + i * 0.07, "triangle", NOTES[base + n] ?? NOTES[7], NOTES[base + n] ?? NOTES[7], 0.07, 0.22)));
      return end;
    }, 6),
  hit: () =>
    play("flinch.hit", (ctx, out, t) => {
      hiss(ctx, out, t, 700, 0.6, 0.11, 0.25);
      tone(ctx, out, t, "sawtooth", 220, 70, 0.08, 0.5);
      return tone(ctx, out, t + 0.05, "sine", 110, 40, 0.1, 0.4);
    }, 4),
  life: () =>
    play("flinch.life", (ctx, out, t) => {
      let end = t;
      [3, 5, 7].forEach((n, i) => (end = tone(ctx, out, t + i * 0.08, "sine", NOTES[n], NOTES[n], 0.08, 0.35)));
      return end;
    }),
  stage: () =>
    play("flinch.stage", (ctx, out, t) => {
      let end = t;
      [0, 4, 7].forEach((n, i) => (end = tone(ctx, out, t + i * 0.11, "triangle", NOTES[n % 8] / 2, NOTES[n % 8] / 2, 0.08, 0.3)));
      return end;
    }, 10),
  over: () =>
    play("flinch.over", (ctx, out, t) => {
      let end = t;
      [4, 2, 0].forEach((n, i) => (end = tone(ctx, out, t + i * 0.16, "triangle", NOTES[n] / 2, NOTES[n] / 2.1, 0.08, 0.4)));
      return end;
    }, 9),
};
