import { cueTrack, type Cue } from "../cues";

const VOLUME = 0.272;
const LEVEL = 0.55;
const BPM = 72;
const EIGHTH = 60 / BPM / 3;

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

const tone = (ctx: BaseAudioContext, type: OscillatorType, f: number, level: number, into: AudioNode, nodes: AudioNode[], detune = 0) => {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = f;
  o.detune.value = detune;
  const g = ctx.createGain();
  g.gain.value = level;
  o.connect(g).connect(into);
  nodes.push(g);
  return o;
};

function marimba(out: AudioNode, at: number, f: number, gain: number, pan: number) {
  const ctx = out.context;
  const decay = Math.min(0.55, Math.max(0.16, 0.34 * Math.sqrt(440 / f)));
  const p = panned(out, pan);
  const body = ctx.createGain();
  body.gain.value = 0;
  body.gain.setValueAtTime(0.0001, at);
  body.gain.exponentialRampToValueAtTime(gain, at + 0.003);
  body.gain.setTargetAtTime(0, at + 0.003, decay);
  body.connect(p);
  const bar = ctx.createGain();
  bar.gain.value = 0;
  bar.gain.setValueAtTime(0.0001, at);
  bar.gain.exponentialRampToValueAtTime(gain * 0.22, at + 0.002);
  bar.gain.setTargetAtTime(0, at + 0.002, decay * 0.18);
  bar.connect(p);
  const nodes: AudioNode[] = [p, body, bar];
  const sources: AudioScheduledSourceNode[] = [tone(ctx, "sine", f, 1, body, nodes), tone(ctx, "sine", f * 3.93, 1, bar, nodes), tone(ctx, "sine", f * 9.8, 0.25, bar, nodes)];
  const knock = ctx.createBufferSource();
  knock.buffer = noiseOf(ctx);
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = Math.min(f * 5, 4000);
  band.Q.value = 2;
  const tap = ctx.createGain();
  tap.gain.setValueAtTime(gain * 0.35, at);
  tap.gain.exponentialRampToValueAtTime(0.0001, at + 0.015);
  knock.connect(band).connect(tap).connect(p);
  sources.push(knock);
  nodes.push(band, tap);
  run(sources, nodes, at, at + decay * 5);
}

function ocarina(out: AudioNode, at: number, f: number, dur: number, gain: number, pan: number) {
  const ctx = out.context;
  const end = at + dur;
  const p = panned(out, pan);
  const env = ctx.createGain();
  env.gain.value = 0;
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + 0.045);
  env.gain.setTargetAtTime(gain * 0.82, at + 0.045, 0.25);
  env.gain.setTargetAtTime(0, end, 0.07);
  env.connect(p);
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 5.6;
  const depth = ctx.createGain();
  depth.gain.setValueAtTime(0, at);
  depth.gain.linearRampToValueAtTime(0, at + 0.22);
  depth.gain.linearRampToValueAtTime(11, at + 0.55);
  lfo.connect(depth);
  const nodes: AudioNode[] = [p, env, depth];
  const sources: AudioScheduledSourceNode[] = [lfo];
  for (const [k, level] of [[1, 1], [2, 0.06], [3, 0.035]]) {
    const o = tone(ctx, "sine", f * k, level, env, nodes);
    o.detune.setValueAtTime(-22, at);
    o.detune.linearRampToValueAtTime(0, at + 0.05);
    depth.connect(o.detune);
    sources.push(o);
  }
  const air = ctx.createBufferSource();
  air.buffer = noiseOf(ctx);
  air.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = f * 3;
  band.Q.value = 2.5;
  const breath = ctx.createGain();
  breath.gain.value = 0;
  breath.gain.setValueAtTime(0.0001, at);
  breath.gain.exponentialRampToValueAtTime(0.4, at + 0.02);
  breath.gain.setTargetAtTime(0.05, at + 0.02, 0.05);
  air.connect(band).connect(breath).connect(env);
  sources.push(air);
  nodes.push(band, breath);
  run(sources, nodes, at, end + 0.4);
}

function pizz(out: AudioNode, at: number, f: number, gain: number) {
  const ctx = out.context;
  const env = ctx.createGain();
  env.gain.value = 0;
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + 0.006);
  env.gain.setTargetAtTime(0, at + 0.006, 0.2);
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.setValueAtTime(f * 7, at);
  lp.frequency.setTargetAtTime(f * 1.6, at, 0.05);
  lp.connect(env).connect(out);
  const nodes: AudioNode[] = [env, lp];
  const sources = [tone(ctx, "triangle", f, 1, lp, nodes), tone(ctx, "sawtooth", f, 0.25, lp, nodes, 4), tone(ctx, "sine", f / 2, 0.35, env, nodes)];
  for (const s of sources as OscillatorNode[]) {
    s.frequency.setValueAtTime(s.frequency.value * 1.015, at);
    s.frequency.exponentialRampToValueAtTime(s.frequency.value, at + 0.04);
  }
  run(sources, nodes, at, at + 1.1);
}

function pad(out: AudioNode, at: number, notes: readonly number[], dur: number, gain: number) {
  const ctx = out.context;
  const end = at + dur;
  const env = ctx.createGain();
  env.gain.value = 0;
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + Math.min(0.7, dur * 0.4));
  env.gain.setValueAtTime(gain, end - 0.2);
  env.gain.setTargetAtTime(0, end - 0.2, 0.35);
  env.connect(out);
  const nodes: AudioNode[] = [env];
  const sources: AudioScheduledSourceNode[] = [];
  notes.forEach((m, i) => {
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 1300;
    lp.Q.value = 0.4;
    const p = panned(env, i % 2 ? 0.35 : -0.35);
    lp.connect(p);
    nodes.push(lp, p);
    sources.push(tone(ctx, "triangle", hz(m), 0.5, lp, nodes, -7), tone(ctx, "triangle", hz(m), 0.5, lp, nodes, 7));
  });
  run(sources, nodes, at, end + 1.6);
}

function rustle(out: AudioNode, at: number, gain: number, pan: number) {
  const ctx = out.context;
  const src = ctx.createBufferSource();
  src.buffer = noiseOf(ctx);
  src.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.setValueAtTime(2400, at);
  band.frequency.linearRampToValueAtTime(5200, at + 0.14);
  band.Q.value = 0.8;
  const env = ctx.createGain();
  env.gain.value = 0;
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + 0.05);
  env.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
  const p = panned(out, pan);
  src.connect(band).connect(env).connect(p);
  run([src], [band, env, p], at, at + 0.22);
}

function chime(out: AudioNode, at: number, f: number, gain: number, pan: number) {
  const ctx = out.context;
  const p = panned(out, pan);
  const env = ctx.createGain();
  env.gain.value = 0;
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + 0.002);
  env.gain.setTargetAtTime(0, at + 0.002, 0.9);
  env.connect(p);
  const nodes: AudioNode[] = [p, env];
  run([tone(ctx, "sine", f, 1, env, nodes), tone(ctx, "sine", f * 2.76, 0.18, env, nodes), tone(ctx, "sine", f * 5.4, 0.05, env, nodes)], nodes, at, at + 4.5);
}

const CHORDS: Record<string, readonly string[]> = {
  D: ["D3", "F#4", "A4", "D5"],
  Dadd9: ["D3", "F#4", "A4", "E5"],
  "E/D": ["D3", "E4", "G#4", "B4"],
  Bm7: ["B2", "D4", "F#4", "A4"],
  Bm: ["B2", "D4", "F#4", "B4"],
  Gmaj7: ["G2", "D4", "F#4", "B4"],
  G: ["G2", "D4", "G4", "B4"],
  A: ["A2", "E4", "A4", "C#5"],
  "D/F#": ["F#2", "D4", "F#4", "A4"],
  E7: ["E2", "D4", "G#4", "B4"],
  Em7: ["E2", "D4", "G4", "B4"],
  A7: ["A2", "E4", "G4", "C#5"],
  A7sus: ["A2", "D4", "E4", "G4"],
  "A/G": ["G2", "E4", "A4", "C#5"],
  "F#m7": ["F#2", "E4", "A4", "C#5"],
  "E/G#": ["G#2", "E4", "G#4", "B4"],
};

const FORM = [
  "D", "D", "Dadd9", "D",
  "D", "E/D", "Bm7", "Gmaj7", "D", "E/D", "Gmaj7", "A",
  "Bm", "G", "D/F#", "E7", "Bm", "G", "Em7", "A7sus A7",
  "Gmaj7", "A/G", "F#m7", "Bm7", "Em7", "E/G#", "Gmaj7", "A7",
  "D", "E/D", "Bm7", "Gmaj7", "Em7", "A7",
  "Dadd9",
].map((bar) => bar.split(" "));
const FINAL = FORM.length - 1;
const GROWN = 4;
const LEAFY = 12;
const BLOOM = 20;
const AGAIN = 28;

const OPENING = ["0 F#5 3, 3 E5 1, 4 D5 1, 5 E5 1", "0 F#5 2, 2 G#5 1, 3 B5 3", "0 A5 2, 2 F#5 1, 3 D5 3"];
const MELODY: [number, string[]][] = [
  [GROWN, [...OPENING, "0 E5 3, 3 F#5 1, 4 G5 1, 5 A5 1", "0 B5 2, 2 A5 1, 3 F#5 2, 5 D5 1", "0 E5 2, 2 G#5 1, 3 F#5 2, 5 E5 1", "0 D5 2, 2 E5 1, 3 B4 2, 5 D5 1", "0 E5 2, 2 C#5 1, 3 A4 3"]],
  [LEAFY, ["0 D5 3, 3 F#5 3", "0 B5 4, 4 A5 1, 5 G5 1", "0 F#5 3, 3 A5 2, 5 D6 1", "0 D6 2, 2 B5 1, 3 G#5 3", "0 F#5 2, 2 B5 1, 3 D6 2, 5 C#6 1", "0 B5 3, 3 G5 2, 5 D5 1", "0 E5 2, 2 G5 1, 3 B5 2, 5 A5 1", "0 A5 3, 3 G5 1, 4 E5 1, 5 C#5 1"]],
  [BLOOM, ["0 F#5 1, 1 G5 1, 2 A5 1, 3 B5 3", "0 C#6 2, 2 B5 1, 3 A5 2, 5 E5 1", "0 A5 3, 3 C#6 2, 5 E6 1", "0 D6 4, 4 C#6 1, 5 B5 1", "0 G5 1, 1 A5 1, 2 B5 1, 3 D6 2, 5 B5 1", "0 G#5 3, 3 B5 2, 5 E6 1", "0 F#6 3, 3 E6 1, 4 D6 1, 5 B5 1", "0 C#6 2, 2 A5 1, 3 G5 2, 5 E5 1"]],
  [AGAIN, [...OPENING, "0 E5 3, 3 F#5 1, 4 G5 1, 5 B5 1", "0 A5 3, 3 G5 2, 5 E5 1", "0 E5 2, 2 F#5 1, 3 G5 2, 5 C#5 1", "0 D5 6"]],
];

const SEED = [[0], [0, 3], [0, 2, 3, 5], [0, 1, 2, 3, 4, 5]];
const CHIMES = ["A6", "F#6", "E6", "D6", "B5", "A5", "F#5", "E5", "D5"];

const clock = () => {
  const slow = (FINAL - 2) * 6;
  const at = [0];
  for (let e = 0; e <= FORM.length * 6 + 6; e++) {
    const drag = e < slow ? 1 : 1 + 0.45 * Math.min(1, (e - slow) / 10);
    at.push(at[e] + EIGHTH * drag);
  }
  return (bar: number, eighth: number) => {
    const x = bar * 6 + eighth;
    const i = Math.floor(x);
    return at[i] + (at[i + 1] - at[i]) * (x - i);
  };
};

export function sproutCues(): Cue[] {
  const cues: Cue[] = [];
  const scale = VOLUME * LEVEL;
  const time = clock();
  const push = (t: number, dur: number, fire: (out: AudioNode, when: number) => void) => cues.push({ t, dur, fire });
  const chordAt = (bar: number, eighth: number) => {
    const names = FORM[bar];
    return CHORDS[names[eighth >= 3 && names.length > 1 ? 1 : 0]];
  };

  for (let bar = 0; bar < FINAL; bar++) {
    const steps = SEED[Math.min(bar, SEED.length - 1)];
    const lift = bar >= BLOOM && bar < AGAIN ? 1.15 : 1;
    for (const e of steps) {
      const [, a, b, c] = chordAt(bar, e).map(pitch);
      const arc = [a, b, c, a + 12, c, b][e];
      const accent = e === 0 ? 1 : e === 3 ? 0.85 : 0.68;
      push(time(bar, e), 2, (out, w) => marimba(out, w, hz(arc), 0.15 * accent * lift * scale, e % 2 ? 0.28 : -0.2));
    }
  }
  CHORDS.Dadd9.slice(1).forEach((n, i) => push(time(FINAL, i * 0.25), 3, (out, w) => marimba(out, w, hz(pitch(n)), 0.13 * scale, -0.2 + i * 0.2)));

  for (let bar = GROWN; bar <= FINAL; bar++) {
    const [first, second = first] = FORM[bar];
    const root = pitch(CHORDS[first][0]);
    const other = pitch(CHORDS[second][0]);
    push(time(bar, 0), 1.2, (out, w) => pizz(out, w, hz(root), 0.42 * scale));
    if (bar === FINAL) continue;
    push(time(bar, 3), 1.2, (out, w) => pizz(out, w, hz(second === first ? root + 7 : other), 0.32 * scale));
    if (bar >= BLOOM && bar < AGAIN) push(time(bar, 5), 1.2, (out, w) => pizz(out, w, hz(root + 12), 0.2 * scale));
  }

  for (let bar = LEAFY; bar < FINAL; bar++) {
    const v = FORM[bar].map((n) => CHORDS[n].slice(1).map(pitch));
    const len = time(bar + 1, 0) - time(bar, 0);
    const soft = bar >= AGAIN ? 0.7 : 1;
    if (v.length > 1) v.forEach((notes, i) => push(time(bar, i * 3), len / 2 + 2, (out, w) => pad(out, w, notes, len / 2, 0.05 * soft * scale)));
    else push(time(bar, 0), len + 2, (out, w) => pad(out, w, v[0], len, 0.05 * soft * scale));
    for (const e of [3, 5]) push(time(bar, e), 0.22, (out, w) => rustle(out, w, (e === 3 ? 0.17 : 0.09) * soft * scale, e === 3 ? 0.4 : -0.4));
  }

  for (const [from, bars] of MELODY)
    bars.forEach((line, i) => {
      const bar = from + i;
      for (const part of line.split(",")) {
        const [e, name, len] = part.trim().split(" ");
        const start = time(bar, Number(e));
        const dur = bar === FINAL ? 3.4 : (time(bar, Number(e) + Number(len)) - start) * 0.9;
        const f = hz(pitch(name));
        push(start, dur + 0.45, (out, w) => ocarina(out, w, f, dur, 0.17 * scale, 0.12));
        if (bar >= BLOOM && bar < AGAIN) push(start, 2, (out, w) => marimba(out, w, f * 2, 0.05 * scale, 0.35));
      }
    });

  CHIMES.forEach((n, i) => push(time(FINAL, 1 + i * 0.5), 4.5, (out, w) => chime(out, w, hz(pitch(n)), 0.05 * scale, i % 2 ? 0.45 : -0.45)));
  return cues;
}

export const sprout = cueTrack(sproutCues);
