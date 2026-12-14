import { cueTrack, type Cue } from "../cues";

const VOLUME = 0.272;
const LEVEL = 0.362;
const BPM = 136;
const EIGHTH = 60 / BPM / 2;
const BAR = EIGHTH * 8;

const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
const STEP: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pitch = (name: string) => {
  const [, l, acc, oct] = /^([A-G])(#|b)?(\d)$/.exec(name)!;
  return 12 * (Number(oct) + 1) + STEP[l] + (acc === "#" ? 1 : acc === "b" ? -1 : 0);
};

let noise: AudioBuffer | null = null;
const noiseOf = (ctx: BaseAudioContext) => {
  if (noise?.sampleRate === ctx.sampleRate) return noise;
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noise;
};

const run = (sources: AudioScheduledSourceNode[], nodes: AudioNode[], at: number, stop: number) => {
  for (const s of sources) {
    s.start(at);
    s.stop(stop);
  }
  sources[0].onended = () => [...sources, ...nodes].forEach((n) => n.disconnect());
};

function nylon(out: AudioNode, at: number, f: number, dur: number, gain: number, pan: number) {
  const ctx = out.context;
  const env = ctx.createGain();
  env.gain.value = 0;
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + 0.004);
  env.gain.setTargetAtTime(0, at + 0.004, 0.32);
  env.gain.setTargetAtTime(0, at + dur, 0.035);
  const tone = ctx.createBiquadFilter();
  tone.type = "lowpass";
  tone.Q.value = 0.5;
  tone.frequency.setValueAtTime(Math.min(f * 9, 5200), at);
  tone.frequency.setTargetAtTime(f * 2.2, at, 0.12);
  const p = ctx.createStereoPanner();
  p.pan.value = pan;
  tone.connect(env).connect(p).connect(out);
  const parts: [OscillatorType, number, number][] = [["triangle", 1, 1], ["sine", 2, 0.35], ["sine", 3, 0.1]];
  const sources: OscillatorNode[] = [];
  const nodes: AudioNode[] = [tone, env, p];
  for (const [type, k, level] of parts) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f * k;
    const g = ctx.createGain();
    g.gain.value = level;
    o.connect(g).connect(tone);
    sources.push(o);
    nodes.push(g);
  }
  run(sources, nodes, at, at + dur + 0.25);
}

function flute(out: AudioNode, at: number, f: number, dur: number, gain: number) {
  const ctx = out.context;
  const end = at + dur;
  const env = ctx.createGain();
  env.gain.value = 0;
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain * 0.8, at + 0.07);
  env.gain.linearRampToValueAtTime(gain, at + Math.min(0.3, dur * 0.5));
  env.gain.setValueAtTime(gain, end);
  env.gain.setTargetAtTime(0, end, 0.06);
  const p = ctx.createStereoPanner();
  p.pan.value = 0.22;
  env.connect(p).connect(out);
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 5.1;
  const depth = ctx.createGain();
  depth.gain.setValueAtTime(0, at);
  depth.gain.linearRampToValueAtTime(0, at + 0.25);
  depth.gain.linearRampToValueAtTime(14, at + 0.6);
  lfo.connect(depth);
  const sources: AudioScheduledSourceNode[] = [lfo];
  const nodes: AudioNode[] = [env, p, depth];
  for (const [k, level] of [[1, 1], [2, 0.16], [3, 0.05]]) {
    const o = ctx.createOscillator();
    o.frequency.value = f * k;
    o.detune.value = -30;
    o.detune.setValueAtTime(-30, at);
    o.detune.linearRampToValueAtTime(0, at + 0.06);
    depth.connect(o.detune);
    const g = ctx.createGain();
    g.gain.value = level;
    o.connect(g).connect(env);
    sources.push(o);
    nodes.push(g);
  }
  const air = ctx.createBufferSource();
  air.buffer = noiseOf(ctx);
  air.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = f * 2;
  band.Q.value = 1.2;
  const breath = ctx.createGain();
  breath.gain.value = 0;
  breath.gain.setValueAtTime(0.0001, at);
  breath.gain.exponentialRampToValueAtTime(0.55, at + 0.03);
  breath.gain.setTargetAtTime(0.14, at + 0.03, 0.06);
  air.connect(band).connect(breath).connect(env);
  sources.push(air);
  nodes.push(band, breath);
  run(sources, nodes, at, end + 0.4);
}

function bass(out: AudioNode, at: number, f: number, dur: number, gain: number) {
  const ctx = out.context;
  const env = ctx.createGain();
  env.gain.value = 0;
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + 0.012);
  env.gain.setTargetAtTime(gain * 0.25, at + 0.012, 0.45);
  env.gain.setTargetAtTime(0, at + dur, 0.05);
  const tone = ctx.createBiquadFilter();
  tone.type = "lowpass";
  tone.frequency.setValueAtTime(900, at);
  tone.frequency.setTargetAtTime(380, at, 0.09);
  tone.connect(env).connect(out);
  const sources: OscillatorNode[] = [];
  const nodes: AudioNode[] = [env, tone];
  for (const [type, k, level] of [["sine", 1, 1], ["triangle", 1, 0.45], ["sine", 2, 0.22]] as [OscillatorType, number, number][]) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f * k * 1.02;
    o.frequency.setValueAtTime(f * k * 1.02, at);
    o.frequency.exponentialRampToValueAtTime(f * k, at + 0.035);
    const g = ctx.createGain();
    g.gain.value = level;
    o.connect(g).connect(tone);
    sources.push(o);
    nodes.push(g);
  }
  run(sources, nodes, at, at + dur + 0.3);
}

function shaker(out: AudioNode, at: number, gain: number) {
  const ctx = out.context;
  const src = ctx.createBufferSource();
  src.buffer = noiseOf(ctx);
  src.loop = true;
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 5200;
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 11000;
  const env = ctx.createGain();
  env.gain.value = 0;
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + 0.018);
  env.gain.exponentialRampToValueAtTime(0.0001, at + 0.09);
  src.connect(hp).connect(lp).connect(env).connect(out);
  run([src], [hp, lp, env], at, at + 0.1);
}

function rim(out: AudioNode, at: number, gain: number) {
  const ctx = out.context;
  const env = ctx.createGain();
  env.gain.value = 0;
  env.gain.setValueAtTime(gain, at);
  env.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
  const p = ctx.createStereoPanner();
  p.pan.value = -0.15;
  env.connect(p).connect(out);
  const nodes: AudioNode[] = [env, p];
  const sources: AudioScheduledSourceNode[] = [];
  for (const [f, level, type] of [[1720, 0.5, "sine"], [830, 0.6, "triangle"]] as [number, number, OscillatorType][]) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f * 1.06;
    o.frequency.setValueAtTime(f * 1.06, at);
    o.frequency.exponentialRampToValueAtTime(f, at + 0.01);
    const g = ctx.createGain();
    g.gain.setValueAtTime(level, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + (f > 1000 ? 0.018 : 0.035));
    o.connect(g).connect(env);
    sources.push(o);
    nodes.push(g);
  }
  const click = ctx.createBufferSource();
  click.buffer = noiseOf(ctx);
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = 2600;
  band.Q.value = 3;
  click.connect(band).connect(env);
  sources.push(click);
  nodes.push(band);
  run(sources, nodes, at, at + 0.06);
}

interface Chord {
  v: number[];
  root: number;
  fifth: number;
}

const CHORDS: Record<string, Chord> = {
  Fmaj7: { v: [53, 57, 60, 64], root: 41, fifth: 36 },
  Fmaj9: { v: [53, 57, 64, 67], root: 41, fifth: 36 },
  Gm9: { v: [55, 58, 65, 69], root: 43, fifth: 38 },
  Gm7: { v: [55, 58, 62, 65], root: 43, fifth: 38 },
  C9: { v: [52, 58, 62, 67], root: 36, fifth: 43 },
  C13: { v: [52, 58, 62, 69], root: 36, fifth: 43 },
  C7b9: { v: [52, 58, 61, 67], root: 36, fifth: 43 },
  Am7: { v: [57, 60, 64, 67], root: 45, fifth: 40 },
  Abo7: { v: [56, 59, 62, 65], root: 44, fifth: 38 },
  Em7b5: { v: [52, 55, 58, 62], root: 40, fifth: 46 },
  A7b9: { v: [49, 55, 58, 64], root: 45, fifth: 40 },
  Dm: { v: [50, 57, 62, 65], root: 38, fifth: 45 },
  DmM7: { v: [50, 57, 61, 65], root: 38, fifth: 45 },
  Dm7: { v: [50, 57, 60, 65], root: 38, fifth: 45 },
  Dm6: { v: [50, 57, 59, 65], root: 38, fifth: 45 },
  Cm9: { v: [51, 58, 62, 67], root: 36, fifth: 43 },
  F13: { v: [51, 57, 62, 67], root: 41, fifth: 36 },
  Bbmaj7: { v: [46, 53, 57, 62], root: 34, fifth: 41 },
  Gbmaj7: { v: [54, 58, 61, 65], root: 42, fifth: 37 },
};

const A = [["Fmaj7"], ["Fmaj7"], ["Gm9"], ["C9"], ["Am7"], ["Abo7"], ["Gm7", "C7b9"], ["Fmaj7"]];
const FORM = [
  ["Gm9"], ["C13"], ["Fmaj7"], ["Gm7", "C7b9"],
  ...A,
  ["Em7b5"], ["A7b9"], ["Dm", "DmM7"], ["Dm7", "Dm6"], ["Cm9"], ["F13"], ["Bbmaj7"], ["Gm7", "C7b9"],
  ...A,
  ["Gm9"], ["Gbmaj7"], ["Fmaj9"],
];
const SECTIONS = [0, 4, 12, 20, 28];
const FINAL = FORM.length - 1;

const TUNE_A = ["1 C5 1, 2 F5 1, 3 E5 5", "2 D5 1, 3 C5 1, 4 A4 3, 7 C5 1", "0 Bb4 2, 2 D5 1, 3 F5 1, 4 A5 4", "0 G5 2, 2 F5 1, 3 E5 1, 4 D5 2, 6 E5 2"];
const MELODY: [number, string[]][] = [
  [4, [...TUNE_A, "0 C5 3, 3 E5 1, 4 G5 4", "0 F5 3, 3 D5 1, 4 B4 3, 7 D5 1", "0 Bb4 2, 2 D5 2, 4 E5 1, 5 Db5 1, 6 Bb4 2", "0 A4 6"]],
  [12, ["1 Bb4 1, 2 D5 1, 3 G5 3, 6 F5 1, 7 E5 1", "0 G5 2, 2 E5 1, 3 C#5 3, 6 E5 1, 7 G5 1", "0 F5 4, 4 E5 2, 6 D5 1, 7 C#5 1", "0 D5 3, 3 C5 1, 4 B4 4", "1 Eb5 1, 2 G5 1, 3 D5 5", "2 Eb5 1, 3 D5 1, 4 C5 2, 6 A4 2", "0 D5 2, 2 F5 1, 3 A5 5", "0 G5 2, 2 F5 1, 3 D5 1, 4 Bb4 1, 5 Db5 1, 6 E5 2"]],
  [20, [...TUNE_A, "0 E5 2, 2 G5 1, 3 A5 5", "0 Ab5 3, 3 F5 1, 4 D5 2, 6 B4 2", "0 D5 2, 2 Bb4 1, 3 D5 1, 4 G5 2, 6 E5 2", "0 F5 6"]],
  [28, ["0 A5 3, 3 G5 1, 4 F5 2, 6 D5 2", "0 F5 3, 3 Db5 1, 4 Bb4 4", "2 C5 1, 3 E5 1, 4 G5 4", "0 F5 10"]],
];

const chordAt = (bar: number, eighth: number) => {
  const names = FORM[Math.min(bar, FINAL)];
  return CHORDS[names[eighth >= 4 && names.length > 1 ? 1 : 0]];
};

export function softLandingCues(): Cue[] {
  const cues: Cue[] = [];
  const scale = VOLUME * LEVEL;
  const at = (bar: number, eighth: number) => bar * BAR + eighth * EIGHTH;
  const push = (t: number, dur: number, fire: (out: AudioNode, when: number) => void) => cues.push({ t, dur, fire });

  const strum = (t: number, c: Chord, ring: number, gain: number, spread: number) =>
    c.v.forEach((m, i) => {
      const lift = i === 0 ? 1.2 : 0.85;
      push(t + i * spread, ring + 0.3, (out, w) => nylon(out, w, hz(m), ring, gain * lift * scale, -0.25 + i * 0.06));
    });

  for (let bar = 0; bar < FINAL; bar++) {
    const hits = bar % 2 === 0 ? [0, 3, 6] : [1, 4, 7];
    const anticipated = bar % 2 === 0 && bar > 0 && !SECTIONS.includes(bar);
    for (const e of hits) {
      if (e === 0 && anticipated) continue;
      const ahead = e === 7;
      const c = ahead ? chordAt(bar + 1, 0) : chordAt(bar, e);
      const ring = (ahead ? 4 : 3) * EIGHTH;
      strum(at(bar, e), c, ring, e === 0 || ahead ? 0.12 : 0.095, 0.011);
    }
  }
  strum(at(FINAL, 0), CHORDS.Fmaj9, 3.4, 0.13, 0.045);

  for (let bar = 1; bar <= FINAL; bar++) {
    const names = FORM[bar];
    if (bar === FINAL) {
      push(at(bar, 0), 3.6, (out, w) => bass(out, w, hz(41), 3.2, 0.4 * scale));
      continue;
    }
    const first = CHORDS[names[0]];
    const second = names.length > 1 ? CHORDS[names[1]] : null;
    push(at(bar, 0), 1.2, (out, w) => bass(out, w, hz(first.root), 3 * EIGHTH, 0.4 * scale));
    push(at(bar, 4), 1.2, (out, w) => bass(out, w, hz(second ? second.root : first.fifth), 3 * EIGHTH, 0.34 * scale));
  }

  const shakes = [0.45, 0.22, 0.8, 0.3];
  for (let bar = 0; bar < FINAL; bar++) {
    const soft = bar >= 12 && bar < 20 ? 0.75 : 1;
    for (let s = 0; s < 16; s++) push(bar * BAR + s * (EIGHTH / 2), 0.1, (out, w) => shaker(out, w, 0.1 * shakes[s % 4] * soft * scale));
  }

  const clave = [[0, 3, 6], [2, 5]];
  for (let bar = 2; bar < FINAL; bar++) for (const e of clave[bar % 2]) push(at(bar, e), 0.06, (out, w) => rim(out, w, 0.2 * scale));
  push(at(FINAL, 0), 0.06, (out, w) => rim(out, w, 0.16 * scale));

  for (const [from, bars] of MELODY)
    bars.forEach((line, i) => {
      const bar = from + i;
      for (const part of line.split(",")) {
        const [e, name, len] = part.trim().split(" ");
        const dur = Number(len) * EIGHTH * (bar > FINAL ? 1 : 0.92);
        push(at(bar, Number(e)), dur + 0.45, (out, w) => flute(out, w, hz(pitch(name)), dur, 0.15 * scale));
      }
    });
  return cues;
}

export const softLanding = cueTrack(softLandingCues);
