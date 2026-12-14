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
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(out);
  return g;
}

function tone(ctx: BaseAudioContext, out: AudioNode, t: number, type: OscillatorType, f0: number, f1: number, gain: number, dur: number) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  o.connect(env(ctx, out, t, gain, 0.004, dur));
  o.start(t);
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
  crackle: () =>
    play("skyfork.crackle", (ctx, out, t) => hiss(ctx, out, t, 5200, 3, 0.02, 0.08), 22),
  strike: (near: number) =>
    play("skyfork.strike", (ctx, out, t) => {
      hiss(ctx, out, t, 2600, 0.5, 0.06 + near * 0.06, 0.12);
      hiss(ctx, out, t + 0.04, 260, 0.7, 0.05 + near * 0.06, 0.7);
      return tone(ctx, out, t, "sine", 90, 38, 0.05 + near * 0.06, 0.6);
    }, 7),
  stun: (mine: boolean) =>
    play("skyfork.stun", (ctx, out, t) => {
      if (!mine) return tone(ctx, out, t, "triangle", 660, 330, 0.03, 0.3);
      tone(ctx, out, t, "sawtooth", 440, 110, 0.06, 0.45);
      let end = t;
      for (let i = 0; i < 4; i++) end = tone(ctx, out, t + 0.45 + i * 0.22, "sine", 1568, 1480, 0.025, 0.12);
      return end;
    }, mine ? 8 : 16),
  spark: (mine: boolean, n: number, air: boolean) =>
    play("skyfork.spark", (ctx, out, t) => {
      const f = NOTES[n % NOTES.length] * (mine ? 2 : 1);
      const end = tone(ctx, out, t, mine ? "triangle" : "sine", f, f, mine ? 0.05 : 0.022, 0.12);
      return air ? tone(ctx, out, t + 0.06, "triangle", f * 1.5, f * 1.5, mine ? 0.04 : 0.015, 0.14) : end;
    }, mine ? 14 : 19),
  charge: () => play("skyfork.charge", (ctx, out, t) => tone(ctx, out, t, "sawtooth", 70, 140, 0.018, 0.5), 20),
  jump: () => play("skyfork.jump", (ctx, out, t) => tone(ctx, out, t, "triangle", 300, 620, 0.035, 0.12), 19),
  hop: () =>
    play("skyfork.hop", (ctx, out, t) => {
      tone(ctx, out, t, "triangle", NOTES[4], NOTES[4], 0.04, 0.1);
      return tone(ctx, out, t + 0.07, "triangle", NOTES[6], NOTES[6], 0.04, 0.16);
    }, 14),
  lantern: () => play("skyfork.lantern", (ctx, out, t) => tone(ctx, out, t, "sine", NOTES[3], NOTES[3] * 1.01, 0.025, 0.5), 14),
  lanternPick: (mine: boolean) =>
    play("skyfork.lanternPick", (ctx, out, t) => {
      let end = t;
      (mine ? [2, 4, 5, 7] : [4, 2, 1]).forEach((n, i) => (end = tone(ctx, out, t + i * 0.07, mine ? "triangle" : "sine", NOTES[n] * (mine ? 1 : 0.5), NOTES[n] * (mine ? 1 : 0.5), mine ? 0.05 : 0.03, 0.2)));
      return end;
    }, mine ? 7 : 12),
  dash: () => play("skyfork.dash", (ctx, out, t) => hiss(ctx, out, t, 1800, 1.2, 0.04, 0.14), 24),
  gust: () => play("skyfork.gust", (ctx, out, t) => hiss(ctx, out, t, 500, 0.6, 0.05, 1.4), 19),
  ball: () =>
    play("skyfork.ball", (ctx, out, t) => {
      tone(ctx, out, t, "square", 120, 160, 0.025, 0.9);
      return hiss(ctx, out, t, 3000, 4, 0.02, 0.9);
    }, 11),
  hail: () =>
    play("skyfork.hail", (ctx, out, t) => {
      let end = t;
      for (let i = 0; i < 5; i++) end = hiss(ctx, out, t + i * 0.09, 4200, 6, 0.03, 0.04);
      return end;
    }, 30),
  rod: () =>
    play("skyfork.rod", (ctx, out, t) => {
      tone(ctx, out, t, "triangle", NOTES[2], NOTES[2], 0.05, 0.2);
      return tone(ctx, out, t + 0.08, "triangle", NOTES[5], NOTES[5], 0.05, 0.3);
    }, 10),
  storm: () =>
    play("skyfork.storm", (ctx, out, t) => {
      hiss(ctx, out, t, 400, 0.5, 0.04, 1.2);
      return tone(ctx, out, t, "sine", 65, 55, 0.07, 1.4);
    }, 10),
  win: () =>
    play("skyfork.win", (ctx, out, t) => {
      let end = t;
      [0, 2, 4, 7].forEach((n, i) => (end = tone(ctx, out, t + i * 0.09, "triangle", NOTES[n], NOTES[n], 0.06, 0.3)));
      return end;
    }, 10),
  lose: () =>
    play("skyfork.lose", (ctx, out, t) => {
      let end = t;
      [4, 2, 0].forEach((n, i) => (end = tone(ctx, out, t + i * 0.16, "triangle", NOTES[n] / 2, NOTES[n] / 2.1, 0.06, 0.4)));
      return end;
    }, 11),
};
