import { quantumStart } from "../../engine/audio/oscillator";
import type { Cue } from "./cues";
import type { Note } from "./notes";

export interface Layer {
  type: OscillatorType;
  ratio: number;
  level: number;
  cents?: number;
  hz?: number;
}

export interface Patch {
  layers: readonly Layer[];
  cutoff: number;
  open: number;
  q: number;
  close: number;
  attack: number;
  release: number;
  sustain?: readonly [level: number, tau: number];
  glide?: number;
  drop?: readonly [ratio: number, tau: number];
}

export interface Step {
  t: number;
  freq: number;
  dur: number;
  gain?: number;
  cutoff?: number;
}

export interface Bass {
  patch: Patch;
  steps: readonly Step[];
  from?: number;
}

const pitch = (l: Layer, f: number, lift = 1) => f * l.ratio * lift * 2 ** ((l.cents ?? 0) / 1200) + (l.hz ?? 0);

const tail = ({ patch, steps }: Bass) => {
  const last = steps[steps.length - 1];
  return last.t + last.dur + patch.release * 8;
};

export function playBass(out: AudioNode, { patch: p, steps, from }: Bass, at: number, gain: number) {
  const ctx = out.context;
  const amp = ctx.createGain();
  amp.gain.value = 0;
  amp.gain.setValueAtTime(0, at);
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.Q.value = p.q;
  lp.frequency.value = steps[0].cutoff ?? p.cutoff;
  lp.connect(amp).connect(out);
  const made: AudioNode[] = [amp, lp];
  const oscs = p.layers.map((l) => {
    const o = ctx.createOscillator();
    o.type = l.type;
    o.frequency.value = pitch(l, from ?? steps[0].freq, p.drop?.[0]);
    const g = ctx.createGain();
    g.gain.value = l.level;
    o.connect(g).connect(lp);
    made.push(o, g);
    return o;
  });
  steps.forEach((s, i) => {
    const t = at + s.t;
    p.layers.forEach((l, k) => {
      const f = oscs[k].frequency;
      const hz = pitch(l, s.freq);
      if (p.drop) {
        f.setValueAtTime(pitch(l, s.freq, p.drop[0]), t);
        f.setTargetAtTime(hz, t, p.drop[1]);
      } else if (p.glide && (i > 0 || from !== undefined)) f.setTargetAtTime(hz, t, p.glide);
      else if (i > 0) f.setValueAtTime(hz, t);
    });
    const cut = s.cutoff ?? p.cutoff;
    if (p.open) {
      lp.frequency.setTargetAtTime(cut + p.open, t, 0.004);
      lp.frequency.setTargetAtTime(cut, t + 0.015, p.close);
    } else lp.frequency.setTargetAtTime(cut, t, p.close);
    const level = gain * (s.gain ?? 1);
    amp.gain.setTargetAtTime(level, t, p.attack);
    if (p.sustain) amp.gain.setTargetAtTime(level * p.sustain[0], t + p.attack * 3, p.sustain[1]);
    const next = steps[i + 1];
    if (!next || next.t > s.t + s.dur + 1e-6) amp.gain.setTargetAtTime(0, t + s.dur, p.release);
  });
  const end = at + tail({ patch: p, steps });
  for (const o of oscs) {
    o.start(quantumStart(ctx, at));
    o.stop(end);
  }
  oscs[0].onended = () => made.forEach((n) => n.disconnect());
}

const relative = (patch: Patch, steps: readonly Step[], from?: number): Bass => ({ patch, from, steps: steps.map((s) => ({ ...s, t: s.t - steps[0].t })) });

export function bassCue(patch: Patch, steps: readonly Step[], gain: number, from?: number): Cue {
  const b = relative(patch, steps, from);
  return { t: steps[0].t, dur: tail(b), fire: (out, at) => playBass(out, b, at, gain) };
}

export function bassNote(patch: Patch, steps: readonly Step[], gain: number, from?: number): Note {
  const bass = relative(patch, steps, from);
  return { t: steps[0].t, freq: steps[0].freq, dur: tail(bass), gain, type: "sine", bass };
}
