import { cueTrack, type Cue } from "../cues";

const VOLUME = 0.272;
const LEVEL = 1.153;
const BPM = 116;
const SIXTEENTH = 60 / BPM / 4;
const BAR = SIXTEENTH * 8;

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

const noiseSource = (ctx: BaseAudioContext) => {
  const s = ctx.createBufferSource();
  s.buffer = noiseOf(ctx);
  s.loop = true;
  return s;
};

const filter = (ctx: BaseAudioContext, type: BiquadFilterType, f: number, q = 0.7) => {
  const b = ctx.createBiquadFilter();
  b.type = type;
  b.frequency.value = f;
  b.Q.value = q;
  return b;
};

function brass(out: AudioNode, at: number, f: number, dur: number, gain: number, bright: number, pan: number) {
  const ctx = out.context;
  const end = at + dur;
  const env = ctx.createGain();
  env.gain.value = 0;
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + 0.035);
  env.gain.setTargetAtTime(gain * 0.8, at + 0.035, 0.08);
  env.gain.setTargetAtTime(0, end, 0.035);
  const bite = filter(ctx, "lowpass", f, 4);
  bite.frequency.setValueAtTime(f * 1.1, at);
  bite.frequency.linearRampToValueAtTime(f * bright, at + 0.07);
  bite.frequency.setTargetAtTime(f * bright * 0.65, at + 0.07, 0.15);
  const p = ctx.createStereoPanner();
  p.pan.value = pan;
  bite.connect(env).connect(p).connect(out);
  const sources: AudioScheduledSourceNode[] = [];
  const nodes: AudioNode[] = [env, bite, p];
  for (const cents of [-6, 5]) {
    const o = ctx.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = f;
    o.detune.value = cents - 45;
    o.detune.setValueAtTime(cents - 45, at);
    o.detune.linearRampToValueAtTime(cents, at + 0.045);
    const g = ctx.createGain();
    g.gain.value = 0.5;
    o.connect(g).connect(bite);
    sources.push(o);
    nodes.push(g);
  }
  run(sources, nodes, at, end + 0.25);
}

function tuba(out: AudioNode, at: number, f: number, dur: number, gain: number) {
  const ctx = out.context;
  const end = at + dur;
  const env = ctx.createGain();
  env.gain.value = 0;
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + 0.03);
  env.gain.setTargetAtTime(gain * 0.7, at + 0.03, 0.1);
  env.gain.setTargetAtTime(0, end, 0.04);
  const tone = filter(ctx, "lowpass", f * 2, 1.5);
  const thin = filter(ctx, "highpass", f * 1.7, 0.8);
  thin.connect(tone);
  tone.frequency.setValueAtTime(f * 2, at);
  tone.frequency.linearRampToValueAtTime(f * 5, at + 0.05);
  tone.frequency.setTargetAtTime(f * 4, at + 0.05, 0.12);
  tone.connect(env).connect(out);
  const sources: AudioScheduledSourceNode[] = [];
  const nodes: AudioNode[] = [env, tone, thin];
  for (const [type, k, level] of [["sawtooth", 1, 0.9], ["sine", 2, 0.3]] as [OscillatorType, number, number][]) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f * k;
    o.detune.value = -35;
    o.detune.setValueAtTime(-35, at);
    o.detune.linearRampToValueAtTime(0, at + 0.04);
    const g = ctx.createGain();
    g.gain.value = level;
    o.connect(g).connect(thin);
    sources.push(o);
    nodes.push(g);
  }
  run(sources, nodes, at, end + 0.3);
}

function piccolo(out: AudioNode, at: number, f: number, dur: number, gain: number) {
  const ctx = out.context;
  const end = at + dur;
  const env = ctx.createGain();
  env.gain.value = 0;
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + 0.018);
  env.gain.setValueAtTime(gain, end);
  env.gain.setTargetAtTime(0, end, 0.03);
  const p = ctx.createStereoPanner();
  p.pan.value = 0.35;
  env.connect(p).connect(out);
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 6.3;
  const depth = ctx.createGain();
  depth.gain.setValueAtTime(0, at);
  depth.gain.linearRampToValueAtTime(0, at + 0.12);
  depth.gain.linearRampToValueAtTime(11, at + 0.35);
  lfo.connect(depth);
  const sources: AudioScheduledSourceNode[] = [lfo];
  const nodes: AudioNode[] = [env, p, depth];
  for (const [type, level] of [["sine", 1], ["triangle", 0.18]] as [OscillatorType, number][]) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    depth.connect(o.detune);
    const g = ctx.createGain();
    g.gain.value = level;
    o.connect(g).connect(env);
    sources.push(o);
    nodes.push(g);
  }
  const air = noiseSource(ctx);
  const hp = filter(ctx, "highpass", 6000);
  const chiff = ctx.createGain();
  chiff.gain.setValueAtTime(0.0001, at);
  chiff.gain.exponentialRampToValueAtTime(0.25, at + 0.008);
  chiff.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
  air.connect(hp).connect(chiff).connect(env);
  sources.push(air);
  nodes.push(hp, chiff);
  run(sources, nodes, at, end + 0.25);
}

function snare(out: AudioNode, at: number, gain: number) {
  const ctx = out.context;
  const env = ctx.createGain();
  env.gain.value = 0;
  env.gain.setValueAtTime(gain, at);
  env.gain.setTargetAtTime(0, at, 0.05);
  const p = ctx.createStereoPanner();
  p.pan.value = -0.2;
  env.connect(p).connect(out);
  const src = noiseSource(ctx);
  const body = filter(ctx, "bandpass", 2100, 0.8);
  const wires = filter(ctx, "highpass", 4200);
  const wireGain = ctx.createGain();
  wireGain.gain.setValueAtTime(0.7, at);
  wireGain.gain.setTargetAtTime(0, at, 0.075);
  src.connect(body).connect(env);
  src.connect(wires).connect(wireGain).connect(env);
  const head = ctx.createOscillator();
  head.type = "triangle";
  head.frequency.value = 210;
  head.frequency.setValueAtTime(210, at);
  head.frequency.exponentialRampToValueAtTime(168, at + 0.03);
  const headGain = ctx.createGain();
  headGain.gain.setValueAtTime(0.9, at);
  headGain.gain.setTargetAtTime(0, at, 0.025);
  head.connect(headGain).connect(env);
  run([src, head], [env, p, body, wires, wireGain, headGain], at, at + 0.4);
}

function bassDrum(out: AudioNode, at: number, gain: number) {
  const ctx = out.context;
  const env = ctx.createGain();
  env.gain.value = 0;
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + 0.005);
  env.gain.setTargetAtTime(0, at + 0.005, 0.17);
  env.connect(out);
  const drum = ctx.createOscillator();
  drum.frequency.value = 64;
  drum.frequency.setValueAtTime(64, at);
  drum.frequency.exponentialRampToValueAtTime(52, at + 0.25);
  const overtone = ctx.createOscillator();
  overtone.type = "triangle";
  overtone.frequency.value = 101;
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.9, at);
  og.gain.setTargetAtTime(0, at, 0.09);
  drum.connect(env);
  overtone.connect(og).connect(env);
  const felt = noiseSource(ctx);
  const lp = filter(ctx, "lowpass", 380);
  const fg = ctx.createGain();
  fg.gain.setValueAtTime(0.8, at);
  fg.gain.exponentialRampToValueAtTime(0.0001, at + 0.03);
  felt.connect(lp).connect(fg).connect(env);
  run([drum, overtone, felt], [env, og, lp, fg], at, at + 1);
}

function cymbal(out: AudioNode, at: number, gain: number, ring: number) {
  const ctx = out.context;
  const env = ctx.createGain();
  env.gain.value = 0;
  env.gain.setValueAtTime(gain, at);
  env.gain.setTargetAtTime(gain * 0.3, at, 0.05);
  env.gain.setTargetAtTime(0, at + 0.08, ring / 4);
  const p = ctx.createStereoPanner();
  p.pan.value = 0.25;
  env.connect(p).connect(out);
  const src = noiseSource(ctx);
  const hp = filter(ctx, "highpass", 5200);
  const shimmer = filter(ctx, "peaking", 8500, 2);
  shimmer.gain.value = 6;
  src.connect(hp).connect(shimmer).connect(env);
  run([src], [env, p, hp, shimmer], at, at + ring + 0.1);
}

interface Chord {
  root: number;
  fifth: number;
  pah: number[];
}

const CHORDS: Record<string, Chord> = {
  Bb: { root: 34, fifth: 41, pah: [53, 58, 62] },
  F7: { root: 41, fifth: 36, pah: [51, 57, 60] },
  Eb: { root: 39, fifth: 34, pah: [55, 58, 63] },
  Gm: { root: 43, fifth: 38, pah: [55, 58, 62] },
  C7: { root: 36, fifth: 43, pah: [52, 55, 58] },
  F: { root: 41, fifth: 36, pah: [53, 57, 60] },
  Cm: { root: 36, fifth: 43, pah: [55, 60, 63] },
  Ab: { root: 32, fifth: 39, pah: [56, 60, 63] },
  Abm: { root: 32, fifth: 39, pah: [56, 59, 63] },
  "Eb/Bb": { root: 34, fifth: 39, pah: [55, 58, 63] },
  "Bb/F": { root: 41, fifth: 34, pah: [53, 58, 62] },
  Bb7: { root: 34, fifth: 41, pah: [53, 56, 62] },
};

type Drums = "march" | "roll-out" | "taps" | "taps-roll" | "roll" | "call" | "none";

interface Bar {
  chord: string | null;
  trumpet: string;
  piccolo?: string;
  drums: Drums;
  soft?: boolean;
  crash?: boolean;
  double?: boolean;
}

const FIRST = ["0 F4 3, 3 Bb4 1, 4 D5 3, 7 C5 1", "0 Bb4 2, 2 D5 2, 4 F5 4", "0 G5 3, 3 F5 1, 4 Eb5 2, 6 C5 2", "0 D5 2, 2 Bb4 2, 4 F4 4"];
const TRIO_LATE: [string, string, string][] = [
  ["Eb", "0 G4 6, 6 Ab4 2", "0 G6 2, 2 Eb6 2, 4 Bb5 2, 6 Eb6 2"],
  ["Eb", "0 Bb4 6, 6 Eb5 2", "0 G6 1, 1 F6 1, 2 Eb6 1, 3 D6 1, 4 Eb6 2, 6 Bb6 2"],
  ["Ab", "0 Eb5 4, 4 C5 4", "0 Ab6 2, 2 Eb6 2, 4 C6 2, 6 Eb6 2"],
  ["Abm", "0 B4 4, 4 Ab4 4", "0 B6 2, 2 Ab6 2, 4 Eb6 2, 6 B5 2"],
  ["Eb/Bb", "0 Bb4 4, 4 Eb5 4", "0 Bb5 1, 1 Eb6 1, 2 G6 1, 3 Bb6 1, 4 G6 2, 6 Eb6 2"],
  ["Bb7", "0 F5 4, 4 D5 4", "0 D6 1, 1 F6 1, 2 Ab6 1, 3 Bb6 1, 4 Ab6~Bb6 4"],
];

const bar = (chord: string | null, trumpet: string, drums: Drums, more: Partial<Bar> = {}): Bar => ({ chord, trumpet, drums, ...more });

const FORM: Bar[] = [
  bar("Bb", "0 F4 2, 2 Bb4 1, 3 D5 1, 4 F5 4", "march", { crash: true }),
  bar("F7", "0 Eb5 2, 2 C5 2, 4 A4 2, 6 F4 2", "march"),
  bar("Eb", "0 G4 2, 2 Bb4 2, 4 Eb5 2, 6 G5 2", "march"),
  bar("F7", "0 F5 4", "roll-out"),

  bar("Bb", FIRST[0], "march", { crash: true }),
  bar("Bb", FIRST[1], "march"),
  bar("Eb", FIRST[2], "march"),
  bar("Bb", FIRST[3], "march"),
  bar("Gm", "0 D5 3, 3 Eb5 1, 4 D5 2, 6 Bb4 2", "march"),
  bar("C7", "0 C5 3, 3 D5 1, 4 E5 2, 6 G5 2", "march"),
  bar("F", "0 F5 3, 3 Eb5 1, 4 C5 2, 6 A4 2", "march"),
  bar("F7", "0 C5 4", "roll-out", { piccolo: "4 A5 1, 5 Bb5 1, 6 C6 1, 7 Eb6 1" }),
  bar("Bb", FIRST[0], "march", { piccolo: "0 D6 2, 2 Bb5 1, 3 C6 1, 4 D6 1, 5 Eb6 1, 6 F6 2" }),
  bar("Bb", FIRST[1], "march", { piccolo: "0 F6 2, 2 D6 2, 4 Bb5 4" }),
  bar("Eb", FIRST[2], "march", { piccolo: "0 G5 2, 2 Bb5 2, 4 Eb6 2, 6 G6 2" }),
  bar("Bb", FIRST[3], "march", { piccolo: "0 F6~G6 4, 4 D6 2, 6 Bb5 2" }),
  bar("Eb", "0 G5 3, 3 F5 1, 4 Eb5 2, 6 G5 2", "march", { piccolo: "0 Bb5 2, 2 Eb6 1, 3 F6 1, 4 G6 4" }),
  bar("Bb/F", "0 F5 3, 3 D5 1, 4 Bb4 2, 6 D5 2", "march", { piccolo: "0 F6 2, 2 D6 2, 4 F6 2, 6 Bb6 2" }),
  bar("F7", "0 C5 3, 3 D5 1, 4 Eb5 2, 6 A4 2", "march", { piccolo: "0 A6 2, 2 F6 2, 4 Eb6 2, 6 C6 2" }),
  bar("Bb", "0 Bb4 4", "roll-out", { piccolo: "0 D6 2, 2 Bb5 2" }),

  bar("Cm", "0 G4 1, 1 G4 1, 2 G4 2, 4 C5 2, 6 Eb5 2", "march", { crash: true }),
  bar("F7", "0 D5 2, 2 C5 1, 3 A4 1, 4 F4 4", "march"),
  bar("Bb", "0 F4 1, 1 F4 1, 2 F4 2, 4 Bb4 2, 6 D5 2", "march"),
  bar("Gm", "0 Bb4 2, 2 G4 2, 4 D5 4", "march"),
  bar("Eb", "0 G5 3, 3 F5 1, 4 Eb5 1, 5 D5 1, 6 C5 1, 7 Bb4 1", "march", { piccolo: "0 G6 3, 3 F6 1, 4 Eb6 1, 5 D6 1, 6 C6 1, 7 Bb5 1" }),
  bar("C7", "0 Bb4 2, 2 C5 2, 4 E5 2, 6 G5 2", "march"),
  bar("F7", "0 F5 2, 2 Eb5 2, 4 C5 2, 6 A4 2", "march"),
  bar("Bb7", "0 Bb4 2, 2 D5 2, 4 F5 2, 6 Ab4 2", "roll-out"),

  bar("Eb", "0 G4 6, 6 Ab4 2", "taps", { soft: true, crash: true, piccolo: "2 Bb5 1, 3 Eb6 1, 4 G6 2, 6 F6 1, 7 Eb6 1" }),
  bar("Eb", "0 Bb4 8", "taps", { soft: true, piccolo: "0 D6 1, 1 Eb6 1, 2 F6 1, 3 G6 1, 4 Bb6 2, 6 G6 2" }),
  bar("Ab", "0 C5 4, 4 Eb5 2, 6 C5 2", "taps", { soft: true, piccolo: "0 Ab6 2, 2 G6 1, 3 F6 1, 4 Eb6 2, 6 C6 2" }),
  bar("Eb", "0 Bb4 6, 6 G4 2", "taps", { soft: true, piccolo: "0 Bb5 1, 1 C6 1, 2 D6 1, 3 Eb6 1, 4 G6~Ab6 4" }),
  bar("Ab", "0 C5 6, 6 Bb4 2", "taps", { soft: true, piccolo: "0 Ab6 2, 2 Eb6 2, 4 C6 2, 6 Eb6 2" }),
  bar("Cm", "0 Eb5 4, 4 C5 4", "taps", { soft: true, piccolo: "0 G6 2, 2 Eb6 1, 3 D6 1, 4 C6 2, 6 G5 2" }),
  bar("F7", "0 A4 4, 4 C5 4", "taps", { soft: true, piccolo: "0 A5 1, 1 C6 1, 2 Eb6 1, 3 F6 1, 4 A6 2, 6 F6 2" }),
  bar("Bb7", "0 Bb4 8", "taps-roll", { soft: true, piccolo: "0 F6~G6 4, 4 D6 1, 5 Eb6 1, 6 F6 1, 7 Ab6 1" }),
  ...TRIO_LATE.map(([c, t, p]) => bar(c, t, "taps", { soft: true, piccolo: p })),
  bar("Eb", "0 Eb5 8", "taps", { soft: true, piccolo: "0 G6 6" }),
  bar("Eb", "", "roll", { soft: true }),

  bar(null, "0 C5 1, 1 C5 1, 2 Eb5 2", "call"),
  bar(null, "0 D5 1, 1 D5 1, 2 F5 2", "call"),
  bar(null, "", "roll"),
  bar("Bb7", "0 F5 1, 1 Eb5 1, 2 D5 1, 3 C5 1, 4 Bb4 1, 5 Ab4 1, 6 F4 2", "roll-out"),

  ...TRIO_LATE.map(([c, t, p], i) => bar(c, t, "march", { piccolo: p, crash: i % 2 === 0, double: true })),
  bar("Eb", "0 Eb5 3", "none", { piccolo: "0 G6 3", crash: true, double: true }),
];

const BREAK_TUBA: Record<number, string> = { 44: "4 G2 2, 6 C3 2", 45: "4 F2 2, 6 Bb2 2", 46: "0 F2 2, 2 G2 2, 4 Ab2 2, 6 A2 2" };
const STING = 6;
const PICKUP = 0.05;

const notes = (line: string) =>
  line
    .split(",")
    .filter((p) => p.trim())
    .map((p) => {
      const [pos, name, len] = p.trim().split(" ");
      return { pos: Number(pos), names: name.split("~"), len: Number(len) };
    });

export function tinParadeCues(): Cue[] {
  const cues: Cue[] = [];
  const scale = VOLUME * LEVEL;
  const at = (b: number, pos: number) => PICKUP + b * BAR + pos * SIXTEENTH;
  const push = (t: number, dur: number, fire: (out: AudioNode, when: number) => void) => cues.push({ t, dur, fire });
  const hit = (t: number, g: number) => push(t, 0.4, (out, w) => snare(out, w, g * scale));
  const roll = (t: number, len: number, from: number, to: number) => {
    const n = Math.round(len * 2);
    for (let i = 0; i < n; i++) hit(t + (i * SIXTEENTH) / 2, from + ((to - from) * i) / n);
  };

  FORM.forEach((b, i) => {
    const soft = b.soft ? 0.6 : 1;
    const chord = b.chord ? CHORDS[b.chord] : null;
    const last = i === FORM.length - 1;
    if (chord) {
      const oomLen = (b.soft ? 3.5 : 2.5) * SIXTEENTH;
      push(at(i, 0), oomLen + 0.35, (out, w) => tuba(out, w, hz(chord.root), oomLen, 0.24 * soft * scale));
      if (!last) push(at(i, 4), oomLen + 0.35, (out, w) => tuba(out, w, hz(chord.fifth), oomLen, 0.21 * soft * scale));
      for (const pos of last ? [] : [2, 6])
        for (const m of chord.pah) push(at(i, pos), 0.4, (out, w) => brass(out, w, hz(m), 1.3 * SIXTEENTH, 0.045 * soft * scale, 2.6, -0.3));
    }
    for (const n of notes(BREAK_TUBA[i] ?? "")) push(at(i, n.pos), 0.6, (out, w) => tuba(out, w, hz(pitch(n.names[0])), n.len * SIXTEENTH * 0.8, 0.26 * scale));

    for (const n of notes(b.trumpet)) {
      const dur = n.len * SIXTEENTH * (n.len <= 1 ? 0.7 : 0.88);
      const f = hz(pitch(n.names[0]));
      const g = (b.soft ? 0.085 : 0.12) * (b.double ? 1.1 : 1) * scale;
      push(at(i, n.pos), dur + 0.3, (out, w) => brass(out, w, f, dur, g, b.soft ? 4 : 6.5, 0.1));
      if (b.double) push(at(i, n.pos), dur + 0.3, (out, w) => brass(out, w, f / 2, dur, g * 0.6, 5, -0.1));
    }

    for (const n of notes(b.piccolo ?? "")) {
      if (n.names.length === 2) {
        for (let k = 0; k < n.len * 2; k++) {
          const f = hz(pitch(n.names[k % 2]));
          push(at(i, n.pos + k / 2), 0.35, (out, w) => piccolo(out, w, f, SIXTEENTH * 0.5, 0.05 * scale));
        }
        continue;
      }
      const dur = n.len * SIXTEENTH * (n.len <= 1 ? 0.75 : 0.9);
      const f = hz(pitch(n.names[0]));
      push(at(i, n.pos), dur + 0.3, (out, w) => piccolo(out, w, f, dur, 0.055 * scale));
    }

    const loud = b.soft ? 0.45 : 1;
    if (b.drums === "march" || b.drums === "roll-out") {
      const pattern = i % 2 === 0 ? [0, 2, 3, 4, 6] : [0, 2, 4, 5, 6, 7];
      const flam = i % 2 === 0 ? 0 : 4;
      for (const pos of pattern) {
        if (b.drums === "roll-out" && pos >= 4) continue;
        if (pos === flam) hit(at(i, pos) - 0.025, 0.07 * loud);
        hit(at(i, pos), (pos % 4 === 0 ? 0.22 : 0.12) * loud);
      }
      if (b.drums === "roll-out") roll(at(i, 4), 4, 0.06, 0.2);
    }
    if (b.drums === "taps" || b.drums === "taps-roll") for (const pos of b.drums === "taps" ? [2, 6] : [2]) hit(at(i, pos), 0.06);
    if (b.drums === "taps-roll") roll(at(i, 4), 4, 0.03, 0.1);
    if (b.drums === "roll") roll(at(i, 0), 8, i === 43 ? 0.03 : 0.05, i === 43 ? 0.12 : 0.22);
    if (b.drums === "call") for (const pos of [4, 6]) hit(at(i, pos), 0.22);

    const drumGain = (b.soft ? 0.12 : 0.18) * scale;
    if (b.drums !== "roll" && !last) {
      push(at(i, 0), 1, (out, w) => bassDrum(out, w, drumGain));
      if (b.double) push(at(i, 4), 1, (out, w) => bassDrum(out, w, drumGain * 0.7));
    }
    if (b.crash) push(at(i, 0), 1.6, (out, w) => cymbal(out, w, (b.soft ? 0.04 : 0.08) * scale, 1.4));
  });

  const end = FORM.length - 1;
  const t = at(end, STING);
  push(at(end, 0), 1, (out, w) => bassDrum(out, w, 0.18 * scale));
  for (const m of [55, 58, 63]) push(at(end, 0), 0.6, (out, w) => brass(out, w, hz(m), 2.5 * SIXTEENTH, 0.05 * scale, 3, -0.3));
  hit(at(end, 0), 0.22);
  hit(t - 0.025, 0.08);
  hit(t, 0.26);
  push(t, 1, (out, w) => bassDrum(out, w, 0.21 * scale));
  push(t, 1.3, (out, w) => cymbal(out, w, 0.09 * scale, 1.1));
  push(t, 0.5, (out, w) => tuba(out, w, hz(39), 0.12, 0.27 * scale));
  for (const m of [63, 67, 70, 75]) push(t, 0.5, (out, w) => brass(out, w, hz(m), 0.12, 0.08 * scale, 6, 0.1));
  push(t, 0.4, (out, w) => piccolo(out, w, hz(94), 0.1, 0.06 * scale));
  return cues;
}

export const tinParade = cueTrack(tinParadeCues);
