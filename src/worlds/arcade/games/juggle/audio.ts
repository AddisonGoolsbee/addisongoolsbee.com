import { followMute } from "../../../../engine/audio/context";
const SCALE = [0, 2, 4, 7, 9];
const VOLUME = 0.16;

export function createSound(muted: boolean) {
  let ctx: AudioContext | null = null;
  let out: GainNode | null = null;

  const tone = (freq: number, at: number, length: number, type: OscillatorType, gain: number, slide = freq) => {
    if (!ctx || !out) return;
    const t = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(slide, t + length);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(gain, t + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(env).connect(out);
    osc.start(t);
    osc.stop(t + length + 0.02);
  };

  return {
    unlock() {
      if (ctx) return;
      ctx = new AudioContext();
      out = ctx.createGain();
      out.gain.value = muted ? 0 : VOLUME;
      out.connect(followMute(ctx));
    },
    caught(combo: number, perfect: boolean) {
      const i = (combo - 1) % 15;
      const freq = 392 * Math.pow(2, (SCALE[i % 5] + 12 * Math.floor(i / 5)) / 12);
      tone(freq, 0, 0.16, "triangle", 0.5);
      if (perfect) tone(freq * 2, 0.02, 0.12, "sine", 0.18);
    },
    whiff() {
      tone(150, 0, 0.12, "square", 0.08, 110);
    },
    added() {
      tone(660, 0, 0.12, "sine", 0.3);
      tone(990, 0.09, 0.18, "sine", 0.3);
    },
    dropped() {
      tone(220, 0, 0.5, "triangle", 0.5, 70);
    },
    bounce(speed: number) {
      tone(90 + speed * 10, 0, 0.08, "sine", Math.min(0.4, speed * 0.08));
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
