import { cueTrack, type Cue } from "../cues";

const VOLUME = 0.272;
const LEVEL = 0.398;
const BPM = 102;
const SIXTEENTH = 60 / BPM / 4;
const BAR = SIXTEENTH * 16;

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

const panned = (out: AudioNode, pan: number) => {
  const p = out.context.createStereoPanner();
  p.pan.value = pan;
  p.connect(out);
  return p;
};

const filter = (ctx: BaseAudioContext, type: BiquadFilterType, f: number, q = 0.7) => {
  const b = ctx.createBiquadFilter();
  b.type = type;
  b.frequency.value = f;
  b.Q.value = q;
  return b;
};

const burst = (ctx: BaseAudioContext) => {
  const b = ctx.createBufferSource();
  b.buffer = noiseOf(ctx);
  b.loop = true;
  return b;
};

function clav(out: AudioNode, at: number, notes: readonly number[], dur: number, gain: number) {
  const ctx = out.context;
  const p = panned(out, -0.3);
  const env = ctx.createGain();
  env.gain.value = 0;
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + 0.003);
  env.gain.setTargetAtTime(gain * 0.3, at + 0.003, 0.06);
  env.gain.setTargetAtTime(0, at + dur, 0.02);
  const wah = filter(ctx, "bandpass", 2600, 3);
  wah.frequency.setValueAtTime(2800, at);
  wah.frequency.exponentialRampToValueAtTime(700, at + 0.13);
  const body = filter(ctx, "highpass", 180);
  wah.connect(body).connect(env).connect(p);
  const nodes: AudioNode[] = [p, env, wah, body];
  const sources: OscillatorNode[] = [];
  for (const m of notes)
    for (const [type, level] of [["sawtooth", 0.6], ["square", 0.35]] as [OscillatorType, number][]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = hz(m);
      const g = ctx.createGain();
      g.gain.value = level;
      o.connect(g).connect(wah);
      sources.push(o);
      nodes.push(g);
    }
  run(sources, nodes, at, at + dur + 0.12);
}

function bass(out: AudioNode, at: number, f: number, dur: number, gain: number, from?: number) {
  const ctx = out.context;
  const env = ctx.createGain();
  env.gain.value = 0;
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + 0.006);
  env.gain.setTargetAtTime(gain * 0.55, at + 0.006, 0.12);
  env.gain.setTargetAtTime(0, at + dur, 0.025);
  const lp = filter(ctx, "lowpass", 1600, 5);
  lp.frequency.setValueAtTime(1700, at);
  lp.frequency.setTargetAtTime(260, at, 0.07);
  lp.connect(env).connect(out);
  const nodes: AudioNode[] = [env, lp];
  const sources: OscillatorNode[] = [];
  for (const [type, k, level] of [["sawtooth", 1, 0.55], ["sine", 1, 0.8], ["sine", 0.5, 0.25]] as [OscillatorType, number, number][]) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime((from ?? f) * k, at);
    o.frequency.exponentialRampToValueAtTime(f * k, at + (from ? 0.09 : 0.02));
    const g = ctx.createGain();
    g.gain.value = level;
    o.connect(g).connect(lp);
    sources.push(o);
    nodes.push(g);
  }
  run(sources, nodes, at, at + dur + 0.15);
}

function whistle(out: AudioNode, at: number, f: number, dur: number, gain: number, scoop: number) {
  const ctx = out.context;
  const end = at + dur;
  const p = panned(out, 0.18);
  const env = ctx.createGain();
  env.gain.value = 0;
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + 0.03);
  env.gain.setTargetAtTime(gain * 0.85, at + 0.03, 0.2);
  env.gain.setTargetAtTime(0, end, 0.05);
  env.connect(p);
  const o = ctx.createOscillator();
  o.frequency.setValueAtTime(f * 2 ** (-scoop / 1200), at);
  o.frequency.exponentialRampToValueAtTime(f, at + 0.06);
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 6.2;
  const depth = ctx.createGain();
  depth.gain.setValueAtTime(0, at);
  depth.gain.linearRampToValueAtTime(0, at + 0.16);
  depth.gain.linearRampToValueAtTime(16, at + 0.45);
  lfo.connect(depth).connect(o.detune);
  const g = ctx.createGain();
  g.gain.value = 1;
  o.connect(g).connect(env);
  const air = burst(ctx);
  const band = filter(ctx, "bandpass", f, 9);
  const hiss = ctx.createGain();
  hiss.gain.value = 0.09;
  air.connect(band).connect(hiss).connect(env);
  run([o, lfo, air], [p, env, depth, g, band, hiss], at, end + 0.3);
}

function clap(out: AudioNode, at: number, gain: number) {
  const ctx = out.context;
  const src = burst(ctx);
  const band = filter(ctx, "bandpass", 1250, 1.1);
  const hp = filter(ctx, "highpass", 600);
  const env = ctx.createGain();
  env.gain.value = 0;
  env.gain.setValueAtTime(0.0001, at);
  for (const k of [0, 0.011, 0.022]) {
    env.gain.setValueAtTime(gain, at + k);
    env.gain.exponentialRampToValueAtTime(gain * 0.15, at + k + 0.009);
  }
  env.gain.setValueAtTime(gain * 0.8, at + 0.031);
  env.gain.setTargetAtTime(0, at + 0.031, 0.045);
  const p = panned(out, 0.08);
  src.connect(band).connect(hp).connect(env).connect(p);
  run([src], [band, hp, env, p], at, at + 0.3);
}

function kick(out: AudioNode, at: number, gain: number) {
  const ctx = out.context;
  const o = ctx.createOscillator();
  o.frequency.setValueAtTime(130, at);
  o.frequency.exponentialRampToValueAtTime(46, at + 0.11);
  const env = ctx.createGain();
  env.gain.value = 0;
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + 0.004);
  env.gain.setTargetAtTime(0, at + 0.004, 0.11);
  o.connect(env).connect(out);
  run([o], [env], at, at + 0.6);
}

function hat(out: AudioNode, at: number, gain: number, open: boolean) {
  const ctx = out.context;
  const src = burst(ctx);
  const hp = filter(ctx, "highpass", 7200);
  const env = ctx.createGain();
  env.gain.value = 0;
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + 0.002);
  env.gain.exponentialRampToValueAtTime(0.0001, at + (open ? 0.22 : 0.045));
  const p = panned(out, 0.3);
  src.connect(hp).connect(env).connect(p);
  run([src], [hp, env, p], at, at + (open ? 0.25 : 0.06));
}

function drop(out: AudioNode, at: number, f: number, gain: number, pan: number) {
  const ctx = out.context;
  const o = ctx.createOscillator();
  o.frequency.setValueAtTime(f * 0.8, at);
  o.frequency.exponentialRampToValueAtTime(f, at + 0.015);
  const env = ctx.createGain();
  env.gain.value = 0;
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + 0.003);
  env.gain.setTargetAtTime(0, at + 0.003, 0.09);
  const p = panned(out, pan);
  o.connect(env).connect(p);
  run([o], [env, p], at, at + 0.6);
}

interface Chord {
  clav: readonly string[];
  root: string;
  fifth: number;
  seventh: number;
}

const CHORDS: Record<string, Chord> = {
  Em7: { clav: ["G4", "B4", "D5"], root: "E2", fifth: 7, seventh: 10 },
  A9: { clav: ["G4", "B4", "C#5"], root: "A2", fifth: 7, seventh: 10 },
  Cmaj7: { clav: ["E4", "G4", "B4"], root: "C3", fifth: 7, seventh: 11 },
  "B7#9": { clav: ["D#4", "A4", "D5"], root: "B2", fifth: 7, seventh: 10 },
  Am7: { clav: ["G4", "C5", "E5"], root: "A2", fifth: 7, seventh: 10 },
  D9: { clav: ["F#4", "C5", "E5"], root: "D3", fifth: 7, seventh: 10 },
  Gmaj7: { clav: ["F#4", "B4", "D5"], root: "G2", fifth: 7, seventh: 11 },
  "F#m7b5": { clav: ["E4", "A4", "C5"], root: "F#2", fifth: 6, seventh: 10 },
  B7: { clav: ["D#4", "F#4", "A4"], root: "B2", fifth: 7, seventh: 10 },
  Em9: { clav: ["F#4", "G4", "D5"], root: "E2", fifth: 7, seventh: 10 },
};

const VAMP = ["Em7", "A9", "Em7", "A9"];
const FORM = [
  "Em7", "Em7",
  ...VAMP, "Em7", "A9", "Cmaj7", "B7#9",
  "Am7", "D9", "Gmaj7", "Cmaj7", "F#m7b5", "B7", "Em7", "B7#9",
  "Em7", "Em7",
  ...VAMP, "Cmaj7", "B7#9",
  "Em7", "Em9",
];
const FINAL = FORM.length - 1;
const GROOVE = 2;
const BREAK = 18;
const BACK = 20;

const HOOK = [
  "2 B4 2, 4 D5 2, 6 E5 4, 12 G5 2, 14 E5 2",
  "0 F#5 3, 3 E5 1, 4 C#5 4, 10 B4 2, 12 A4 4",
  "2 B4 2, 4 D5 2, 6 E5 2, 8 G5 2, 10 A5 2, 12 B5 4",
  "0 C#6 2, 2 B5 2, 4 A5 2, 6 G5 2, 8 F#5 6, 14 E5 2",
];
const TURN = ["0 G5 4, 4 E5 2, 6 B5 4, 12 G5 4", "0 F#5 4, 4 D#5 2, 6 A5 2, 8 D5 2, 10 D#5 2, 12 B4 4"];
const MELODY: [number, string[]][] = [
  [GROOVE, [...HOOK, "0 E5 4, 6 G5 2, 8 B5 2, 10 A5 2, 12 G5 2, 14 E5 2", "0 F#5 2, 2 G5 2, 4 A5 6, 12 C#5 2, 14 E5 2", ...TURN]],
  [10, ["0 E5 2, 2 G5 2, 4 A5 4, 10 G5 2, 12 E5 4", "0 F#5 2, 2 A5 2, 4 C6 4, 8 B5 2, 10 A5 2, 12 F#5 4", "0 G5 6, 6 B5 2, 8 D6 6, 14 B5 2", "0 C6 2, 2 B5 2, 4 G5 4, 8 E5 4, 12 G5 4", "0 A5 4, 4 C6 2, 6 E6 4, 12 C6 2, 14 A5 2", "0 B5 4, 4 A5 2, 6 F#5 4, 10 D#5 2, 12 F#5 4", "0 G5 2, 2 E5 2, 4 B4 4, 8 D5 2, 10 E5 2, 12 G5 4", "0 F#5 2, 2 A5 2, 4 D5 4, 8 D#5 6, 14 B4 2"]],
  [BACK, [...HOOK, ...TURN, "0 E5 4, 4 G5 2, 6 B5 2, 8 D6 2, 10 B5 2, 12 E6 4", "0 E6 12"]],
];

const STABS: [number, number, number][] = [[0, 1.5, 1], [3, 1, 0.55], [6, 1.5, 0.8], [8, 1, 0.5], [10, 1, 0.75], [11, 1, 0.45], [14, 1.5, 0.85]];
const PUSH: [number, number, number][] = [[0, 3, 1], [3, 1, 0.7], [6, 1, 0.85], [7, 1, 0.65], [8, 2, 0.9], [11, 1, 0.7], [14, 1, 0.75], [15, 1, 0.7]];
const SPRINKLE = ["E7", "D7", "B6", "A6", "G6", "E6", "D6", "B5", "A6", "G6", "E6", "D6", "B5", "A5", "G5", "E5"];

export function hothouseCues(): Cue[] {
  const cues: Cue[] = [];
  const scale = VOLUME * LEVEL;
  const at = (bar: number, s: number) => bar * BAR + s * SIXTEENTH;
  const push = (t: number, dur: number, fire: (out: AudioNode, when: number) => void) => cues.push({ t, dur, fire });
  const drums = (bar: number) => bar >= GROOVE && (bar < BREAK || bar >= BACK) && bar < FINAL;

  for (let bar = 0; bar < FINAL; bar++) {
    if (bar >= BREAK && bar < BACK) continue;
    const c = CHORDS[FORM[bar]];
    const notes = c.clav.map(pitch);
    for (const [s, len, accent] of STABS) push(at(bar, s), 0.4, (out, w) => clav(out, w, notes, len * SIXTEENTH * 0.8, 0.45 * accent * scale));
  }
  push(at(FINAL, 0), 1.6, (out, w) => clav(out, w, CHORDS.Em9.clav.map(pitch), 1.2, 0.5 * scale));

  for (let bar = GROOVE; bar <= FINAL; bar++) {
    const c = CHORDS[FORM[bar]];
    const root = pitch(c.root);
    if (bar === FINAL) {
      push(at(bar, 0), 2.2, (out, w) => bass(out, w, hz(root), 1.8, 0.36 * scale, hz(root + 7)));
      continue;
    }
    const sparse = bar === BREAK;
    const offsets = [0, 0, 12, c.seventh, c.fifth, 0, c.seventh, 12];
    PUSH.forEach(([s, len, accent], i) => {
      if (sparse && s >= 8) return;
      const m = root + offsets[i];
      const slide = i === 0 && bar % 4 === 2 ? hz(root - 2) : undefined;
      push(at(bar, s), 0.6, (out, w) => bass(out, w, hz(m), len * SIXTEENTH * 0.85, 0.34 * accent * scale, slide));
    });
  }

  for (let bar = 0; bar <= FINAL; bar++) {
    const breaking = bar >= BREAK && bar < BACK;
    if (bar === FINAL) {
      push(at(bar, 0), 0.3, (out, w) => clap(out, w, 1 * scale));
      push(at(bar, 0), 0.6, (out, w) => kick(out, w, 0.5 * scale));
      push(at(bar, 0), 0.3, (out, w) => hat(out, w, 0.12 * scale, true));
      continue;
    }
    for (const s of [4, 12]) push(at(bar, s), 0.3, (out, w) => clap(out, w, 0.95 * scale));
    if (breaking) {
      for (const s of [10, 15]) push(at(bar, s), 0.3, (out, w) => clap(out, w, 0.42 * scale));
      continue;
    }
    if (!drums(bar)) continue;
    for (const s of [0, 7, 10]) push(at(bar, s), 0.6, (out, w) => kick(out, w, (s === 0 ? 0.45 : 0.32) * scale));
    for (let s = 0; s < 16; s++) {
      const open = s === 14 && bar % 2 === 1;
      const level = open ? 0.1 : s % 4 === 2 ? 0.14 : s % 2 ? 0.05 : 0.08;
      push(at(bar, s), 0.3, (out, w) => hat(out, w, level * scale, open));
    }
  }

  SPRINKLE.forEach((n, i) => push(at(BACK - 1, i), 0.6, (out, w) => drop(out, w, hz(pitch(n)), 0.06 * scale, i % 2 ? 0.5 : -0.5)));
  SPRINKLE.slice(0, 8).forEach((n, i) => push(at(FINAL, 2 + i), 0.6, (out, w) => drop(out, w, hz(pitch(n)), 0.04 * scale, i % 2 ? -0.5 : 0.5)));

  let last = 0;
  for (const [from, bars] of MELODY)
    bars.forEach((line, i) => {
      const bar = from + i;
      for (const part of line.split(",")) {
        const [s, name, len] = part.trim().split(" ");
        const m = pitch(name);
        const dur = bar === FINAL ? 2.6 : Number(len) * SIXTEENTH * 0.88;
        const scoop = m > last ? 60 : 25;
        last = m;
        push(at(bar, Number(s)), dur + 0.35, (out, w) => whistle(out, w, hz(m), dur, 0.2 * scale, scoop));
      }
    });
  return cues;
}

export const hothouse = cueTrack(hothouseCues);
