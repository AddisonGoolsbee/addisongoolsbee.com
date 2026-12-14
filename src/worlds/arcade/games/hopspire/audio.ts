import { quantumStart } from "../../../../engine/audio/oscillator";
import { followMute } from "../../../../engine/audio/context";
import type { Material } from "./terrain";

const VOLUME = 0.45;

export function createSound() {
  const ctx = new AudioContext();
  const out = ctx.createGain();
  out.gain.value = VOLUME;
  out.connect(followMute(ctx));
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  const wind = ctx.createBufferSource();
  wind.buffer = noise;
  wind.loop = true;
  const windFilter = ctx.createBiquadFilter();
  windFilter.type = "bandpass";
  windFilter.frequency.value = 500;
  windFilter.Q.value = 0.7;
  const windGain = ctx.createGain();
  windGain.gain.value = 0;
  wind.connect(windFilter).connect(windGain).connect(out);
  wind.start();

  const wind2 = ctx.createOscillator();
  wind2.type = "sine";
  const coilGain = ctx.createGain();
  coilGain.gain.value = 0;
  wind2.connect(coilGain).connect(out);
  wind2.start();

  const tone = (freq: number, at: number, length: number, type: OscillatorType, gain: number, slide = freq) => {
    const t = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(slide, t + length);
    env.gain.value = 0;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(gain, t + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(env).connect(out);
    osc.start(quantumStart(ctx, t));
    osc.stop(t + length + 0.02);
  };

  const hiss = (freq: number, length: number, gain: number, q = 1) => {
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = freq;
    f.Q.value = q;
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + length);
    src.connect(f).connect(env).connect(out);
    src.start(t, Math.random() * 0.5);
    src.stop(t + length + 0.02);
  };

  return {
    hop(speed: number, mat: Material, charged: boolean) {
      if (mat === "drum") {
        tone(110, 0, 0.35, "sine", 0.5, 55);
        tone(330, 0, 0.25, "triangle", 0.15, 660);
        return;
      }
      const f = 150 + speed * 22;
      tone(f, 0, 0.14 + speed * 0.012, "sine", 0.25 + speed * 0.03, f * 1.9);
      if (charged) tone(f * 2, 0.01, 0.12, "triangle", 0.08, f * 3.2);
      if (mat === "ice") tone(2400, 0, 0.08, "sine", 0.12, 2900);
    },
    plant(speed: number, mat: Material) {
      hiss(mat === "ice" ? 3000 : 220, 0.08, Math.min(0.5, 0.1 + speed * 0.03) * (mat === "ice" ? 1.25 : 15.5), 1.2);
      if (mat === "ice") tone(1900, 0, 0.12, "sine", 0.12, 2100);
    },
    bonk(speed: number, mat: Material) {
      hiss(mat === "ice" ? 2600 : 600, 0.1, Math.min(1.4, speed * 0.14), 2);
      tone(90, 0, 0.12, "sine", Math.min(1.4, speed * 0.14), 60);
    },
    slip() {
      hiss(1400, 0.25, 2.5, 3);
    },
    charge(level: number | null) {
      const t = ctx.currentTime;
      if (level === null) {
        coilGain.gain.setTargetAtTime(0, t, 0.02);
        return;
      }
      wind2.frequency.setTargetAtTime(140 + level * 260, t, 0.02);
      coilGain.gain.setTargetAtTime(0.05 + level * 0.063, t, 0.03);
    },
    fall(speed: number) {
      const k = Math.max(0, Math.min(1, (speed - 10) / 16));
      windGain.gain.setTargetAtTime(k * 0.33, ctx.currentTime, 0.15);
      windFilter.frequency.setTargetAtTime(400 + k * 900, ctx.currentTime, 0.2);
    },
    thud(drop: number) {
      tone(70, 0, 0.4, "sine", Math.min(1.1, drop * 0.028), 40);
      hiss(160, 0.3, Math.min(0.7, drop * 0.017), 0.8);
    },
    bell() {
      for (const [ratio, gain, len] of [
        [1, 0.5, 3.2],
        [2.76, 0.22, 2.2],
        [5.4, 0.12, 1.4],
        [8.93, 0.06, 0.9],
      ])
        for (const [at, root] of [
          [0, 523.25],
          [0.32, 659.25],
          [0.64, 783.99],
        ])
          tone(root * ratio, at, len, "sine", gain * 0.34, root * ratio * 0.998);
    },
    camp() {
      for (const [i, f] of [587.3, 880, 1174.7].entries()) tone(f, i * 0.09, 0.7, "triangle", 0.29, f);
      tone(2349.3, 0.27, 0.9, "sine", 0.13, 2349.3);
    },
    catch() {
      hiss(900, 0.5, 0.25, 0.6);
      tone(330, 0, 0.6, "sine", 0.22, 660);
      tone(495, 0.08, 0.6, "sine", 0.12, 990);
    },
    spark() {
      for (const [i, f] of [1318.5, 1760, 2349.3].entries()) tone(f, i * 0.07, 0.5, "sine", 0.12, f);
    },
    suspend() {
      void ctx.suspend();
    },
    resume() {
      void ctx.resume();
    },
    dispose() {
      wind.stop();
      wind2.stop();
      void ctx.close();
    },
  };
}

export type Sound = ReturnType<typeof createSound>;
