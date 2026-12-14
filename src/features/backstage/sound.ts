import { quantumStart } from "../../engine/audio/oscillator";
import { siteAudio } from "../../engine/audio/context";

export type Sound = ReturnType<typeof createSound>;

export function createSound() {
  let ctx: AudioContext | null = null;
  let out: GainNode | null = null;
  let noiseBuffer: AudioBuffer | null = null;

  const audio = () => {
    const site = siteAudio();
    if (!site) return null;
    if (ctx !== site) {
      ctx = site;
      out = ctx.createGain();
      out.gain.value = 1.1;
      out.connect(site.ui);
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    return { ctx, out: out!, noise: noiseBuffer! };
  };

  const tone = (freq: number, end: number, dur: number, gain: number, type: OscillatorType, delay = 0) => {
    const a = audio();
    if (!a) return;
    const { ctx, out } = a;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(end, t + dur);
    env.gain.value = 0;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(env).connect(out);
    osc.start(quantumStart(ctx, t));
    osc.stop(t + dur + 0.02);
  };

  const noise = (dur: number, freq: number, q: number, gain: number, delay = 0, sweepTo = freq) => {
    const a = audio();
    if (!a) return;
    const { ctx, out } = a;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = a.noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freq, t);
    filter.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.02, dur / 4));
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(env).connect(out);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  };

  return {
    breaker(on: boolean) {
      noise(0.03, 3200, 1.2, 0.25);
      tone(on ? 140 : 110, 60, 0.12, 0.35, "triangle", 0.012);
      noise(0.05, 900, 2, 0.12, 0.02);
    },
    tally() {
      noise(0.025, 2600, 3, 0.43);
      tone(420, 300, 0.05, 0.23, "square", 0.002);
      noise(0.03, 1800, 3, 0.31, 0.07);
    },
    bump(strength: number, heavy: boolean) {
      if (heavy) {
        tone(88, 46, 0.22, 0.12 + 0.3 * strength, "sine");
        noise(0.08, 420, 1.2, 0.05 + 0.14 * strength);
        return;
      }
      tone(320 + 200 * strength, 180, 0.06, 0.17 + 0.6 * strength, "triangle");
      noise(0.03, 1800, 2, 0.17 + 0.43 * strength);
    },
    knock() {
      tone(95, 55, 0.16, 0.35, "sine");
      noise(0.06, 500, 1.5, 0.14);
    },
    latch() {
      noise(0.03, 2400, 2, 0.65);
      tone(260, 180, 0.04, 0.26, "square", 0.01);
    },
    creak() {
      noise(0.9, 380, 14, 0.41, 0.05, 620);
      tone(70, 52, 0.9, 0.15, "sawtooth", 0.05);
    },
    thud() {
      tone(62, 38, 0.35, 0.27, "sine");
      noise(0.12, 300, 1, 0.11);
    },
    close() {
      const o = out;
      o?.gain.setTargetAtTime(0, o.context.currentTime, 0.05);
      setTimeout(() => o?.disconnect(), 400);
      ctx = null;
      out = null;
    },
  };
}
