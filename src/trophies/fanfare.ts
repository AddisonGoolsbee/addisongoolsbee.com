import { quantumStart } from "../engine/audio/oscillator";
import { play } from "../engine/sound";
import { hz } from "../engine/sound/scale";
import { voices } from "../engine/sound/voices";

function horn(ctx: AudioContext, out: AudioNode, t: number, f: number, gain: number, hold: number) {
  const end = t + hold + 0.5;
  const g = ctx.createGain();
  g.gain.value = 0;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.025);
  g.gain.setTargetAtTime(gain * 0.7, t + 0.06, 0.08);
  g.gain.setTargetAtTime(0.0001, t + hold, 0.12);
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.Q.value = 0.8;
  lp.frequency.setValueAtTime(f * 1.5, t);
  lp.frequency.linearRampToValueAtTime(f * 5, t + 0.05);
  lp.frequency.setTargetAtTime(f * 2.6, t + 0.08, 0.15);
  lp.connect(g).connect(out);
  for (const d of [-5, 5]) {
    const o = ctx.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = f * 0.985;
    o.frequency.setValueAtTime(f * 0.985, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.04);
    o.detune.value = d;
    o.connect(lp);
    o.start(quantumStart(ctx, t));
    o.stop(end);
  }
  return end;
}

export const LANDS = 0.85;

export const fanfare = () =>
  play(
    "trophy.fanfare",
    (ctx, out, t) => {
      const v = voices(ctx, out);
      v.air(t, 300, 3800, 0.05, LANDS);
      [3, 5, 7].forEach((s, i) => horn(ctx, out, t + LANDS - 0.36 + i * 0.12, hz(s), 0.035, 0.09));
      let end = 0;
      for (const s of [5, 7, 8, 10]) end = Math.max(end, horn(ctx, out, t + LANDS, hz(s), 0.03, 1.1));
      [10, 12, 13, 15, 17].forEach((s, i) => v.bell(t + LANDS + 0.05 + i * 0.07, hz(s), 0.035 - i * 0.004, 1.2));
      v.noise(t + LANDS, "highpass", 5200, 0.7, 0.03, 0.5);
      return Math.max(end, t + LANDS + 1.6);
    },
    6,
  );
