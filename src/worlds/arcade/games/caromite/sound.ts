import { followMute } from "../../../../engine/audio/context";
import type { Event } from "./world";

const VOLUME = 0.2;
const CHIME = [0, 3, 7, 10, 14];

export function createSound(muted: boolean) {
  let ctx: AudioContext | null = null;
  let out: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let bounces = 0;

  const tone = (freq: number, at: number, length: number, type: OscillatorType, gain: number, slide = freq) => {
    if (!ctx || !out) return;
    const t = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + length);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(gain, t + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(env).connect(out);
    osc.start(t);
    osc.stop(t + length + 0.02);
  };

  const hiss = (at: number, length: number, gain: number, from: number, to: number, type: BiquadFilterType = "lowpass") => {
    if (!ctx || !out) return;
    if (!noise) {
      noise = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
      const ch = noise.getChannelData(0);
      for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
    }
    const t = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + length);
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + length);
    src.connect(filter).connect(env).connect(out);
    src.start(t);
    src.stop(t + length);
  };

  const play = (e: Event) => {
    if (e.type === "fire") {
      if (e.rocket) {
        hiss(0, 0.35, 0.35, 600, 3200, "bandpass");
        tone(180, 0, 0.3, "sawtooth", 0.08, 520);
      } else {
        tone(e.player ? 330 : 260, 0, 0.12, "sine", 0.55, 90);
        hiss(0, 0.05, 0.22, 4000, 900);
      }
    } else if (e.type === "bounce") {
      bounces++;
      tone(1320 * Math.pow(2, CHIME[bounces % CHIME.length] / 12), 0, 0.09, "triangle", 0.12);
    } else if (e.type === "clash") {
      tone(1760, 0, 0.12, "sine", 0.18);
      tone(2349, 0.01, 0.1, "sine", 0.12);
    } else if (e.type === "break") {
      hiss(0, 0.18, 0.3, 7000, 2000, "highpass");
      tone(2093 + Math.random() * 400, 0, 0.18, "triangle", 0.12, 1400);
    } else if (e.type === "boom") {
      hiss(0, 0.6, 0.9, 1400, 60);
      tone(110, 0, 0.5, "sine", 0.7, 32);
    } else if (e.type === "pop") {
      hiss(0, 0.25, 0.5, 2600, 200);
      tone(e.player ? 196 : 247, 0, 0.3, "square", 0.08, 70);
    } else if (e.type === "mine") {
      tone(587, 0, 0.07, "sine", 0.3);
      tone(880, 0.07, 0.09, "sine", 0.25);
    } else if (e.type === "clear") [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.075, 0.35, "triangle", 0.28));
    else if (e.type === "dead") [330, 262, 196].forEach((f, i) => tone(f, 0.15 + i * 0.13, 0.32, "triangle", 0.25, f * 0.94));
  };

  return {
    unlock() {
      if (ctx) return;
      ctx = new AudioContext();
      out = ctx.createGain();
      out.gain.value = muted ? 0 : VOLUME;
      out.connect(followMute(ctx));
    },
    play(events: Event[]) {
      if (!ctx) return;
      for (const e of events) if (e.type !== "tread" && e.type !== "fizzle") play(e);
    },
    start(level: number) {
      const root = 294 * Math.pow(2, (level % 5) / 12);
      [0, 7, 12].forEach((s, i) => tone(root * Math.pow(2, s / 12), i * 0.11, 0.28, "sine", 0.22));
    },
    mute(on: boolean) {
      muted = on;
      if (out) out.gain.setTargetAtTime(on ? 0 : VOLUME, out.context.currentTime, 0.03);
    },
    pause() {
      void ctx?.suspend();
    },
    resume() {
      void ctx?.resume();
    },
    dispose() {
      void ctx?.close();
      ctx = null;
      out = null;
    },
  };
}
