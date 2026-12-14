import { quantumStart } from "../../engine/audio/oscillator";
import { siteAudio } from "../../engine/audio/context";

const SILENT = { clack() {}, ping() {}, thud(_: number) {}, tick() {}, crack() {}, whoosh() {}, close() {} };

export function createSound() {
  const site = siteAudio();
  if (!site) return SILENT;
  const ctx = site;
  const master = ctx.createGain();
  master.gain.value = 0.47;
  master.connect(site.ui);
  const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.6), ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  let lastThud = 0;
  let lastTick = 0;

  const envelope = (at: number, peak: number, attack: number, decay: number) => {
    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
    g.connect(master);
    return g;
  };

  const tone = (type: OscillatorType, f0: number, f1: number, peak: number, decay: number, at = ctx.currentTime) => {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = f0;
    osc.frequency.setValueAtTime(f0, at);
    osc.frequency.exponentialRampToValueAtTime(f1, at + decay);
    osc.connect(envelope(at, peak, 0.004, decay));
    osc.start(quantumStart(ctx, at));
    osc.stop(at + decay + 0.05);
  };

  const hiss = (freq: number, q: number, peak: number, decay: number, sweep = freq, at = ctx.currentTime) => {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freq, at);
    filter.frequency.exponentialRampToValueAtTime(sweep, at + decay);
    src.connect(filter);
    filter.connect(envelope(at, peak, Math.min(0.01, decay / 4), decay));
    src.start(at);
    src.stop(at + decay + 0.05);
  };

  return {
    clack() {
      tone("triangle", 2100, 900, 0.3, 0.035);
      tone("sine", 170, 70, 0.6, 0.12);
    },
    ping() {
      tone("sine", 1480, 1400, 0.25, 0.4);
      hiss(4000, 3, 0.28, 0.05);
    },
    thud(strength: number) {
      const now = ctx.currentTime;
      if (now - lastThud < 0.045) return;
      lastThud = now;
      const s = Math.min(1, strength);
      tone("sine", 110 + Math.random() * 50, 48, 0.89 * s, 0.16);
      hiss(700 + Math.random() * 500, 1.4, 0.8 * s, 0.06);
    },
    tick() {
      const now = ctx.currentTime;
      if (now - lastTick < 0.028) return;
      lastTick = now;
      hiss(2600 + Math.random() * 1600, 5, 1.47, 0.03);
    },
    crack() {
      hiss(2400, 0.7, 1.07, 0.22, 700);
      tone("triangle", 320, 60, 0.77, 0.3);
    },
    whoosh() {
      hiss(260, 1.2, 5.3, 0.7, 1900);
    },
    close() {
      master.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
      setTimeout(() => master.disconnect(), 1500);
    },
  };
}

export type Sound = ReturnType<typeof createSound>;
