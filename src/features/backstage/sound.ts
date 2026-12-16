import { quantumStart } from "../../engine/audio/oscillator";
import { siteAudio } from "../../engine/audio/context";
import { sfx, warm } from "../../engine/sound";

export type Sound = ReturnType<typeof createSound>;

export function createSound() {
  for (const id of ["breaker", "bump", "bump-heavy", "knock", "latch", "creak", "thud"]) warm(`backstage.${id}`);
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
      sfx("backstage.breaker", { kind: on ? "on" : "off" });
    },
    tally() {
      noise(0.025, 2600, 3, 0.43);
      tone(420, 300, 0.05, 0.23, "square", 0.002);
      noise(0.03, 1800, 3, 0.31, 0.07);
    },
    bump(strength: number, heavy: boolean) {
      sfx(heavy ? "backstage.bump-heavy" : "backstage.bump", { gain: 0.2 + 0.8 * strength });
    },
    knock() {
      sfx("backstage.knock");
    },
    latch() {
      sfx("backstage.latch");
    },
    creak() {
      sfx("backstage.creak");
    },
    thud() {
      sfx("backstage.thud");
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
