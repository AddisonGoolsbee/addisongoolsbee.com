import { cueTrack, type Cue } from "../cues";

const VOLUME = 0.272;
const LEVEL = 1.675;
const BPM = 70;
const KEY = 15;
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

const RING = 0.22;

function harpsichord(out: AudioNode, at: number, f: number, dur: number, gain: number, pan: number) {
  const ctx = out.context;
  const decay = Math.min(1.3, Math.max(0.3, 0.9 * Math.sqrt(220 / f)));
  const env = ctx.createGain();
  env.gain.value = 0;
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + 0.002);
  env.gain.setTargetAtTime(gain * 0.4, at + 0.002, 0.05);
  env.gain.setTargetAtTime(0, at + 0.08, decay);
  env.gain.setTargetAtTime(0, at + dur, 0.03);
  const bright = ctx.createBiquadFilter();
  bright.type = "lowpass";
  bright.Q.value = 2;
  bright.frequency.setValueAtTime(Math.min(f * 16, 11000), at);
  bright.frequency.setTargetAtTime(Math.min(f * 6, 7000), at, 0.2);
  const lean = ctx.createBiquadFilter();
  lean.type = "highpass";
  lean.frequency.value = 110;
  const p = ctx.createStereoPanner();
  p.pan.value = pan;
  bright.connect(lean).connect(env).connect(p).connect(out);
  const sources: AudioScheduledSourceNode[] = [];
  const nodes: AudioNode[] = [env, bright, lean, p];
  for (const [type, k, cents, level] of [["sawtooth", 1, -3, 0.5], ["sawtooth", 1, 4, 0.5], ["square", 2, 0, 0.16]] as [OscillatorType, number, number, number][]) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f * k;
    o.detune.value = cents;
    const g = ctx.createGain();
    g.gain.value = level;
    o.connect(g).connect(bright);
    sources.push(o);
    nodes.push(g);
  }
  const pluck = ctx.createBufferSource();
  pluck.buffer = noiseOf(ctx);
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = 3800;
  band.Q.value = 1.5;
  const snap = ctx.createGain();
  snap.gain.value = 0;
  snap.gain.setValueAtTime(gain * 0.9, at);
  snap.gain.exponentialRampToValueAtTime(0.0001, at + 0.012);
  pluck.connect(band).connect(snap).connect(p);
  sources.push(pluck);
  nodes.push(band, snap);
  run(sources, nodes, at, at + dur + RING);
}

const RIGHT = [
  "2 A4 1, 3 D5 1, 4 F5 2, 6 E5 1, 7 D5 1, 8 C#5 2, 10 D5 1, 11 E5 1, 12 A4 4",
  "0 Bb4 2, 2 A4 1, 3 G4 1, 4 A4 2, 6 F5 2, 8 E5 1, 9 D5 1, 10 C#5 1, 11 E5 1, 12 D5 4",
  "0 C5 4, 4 A4 2, 6 D5 2, 8 B4 4, 12 C5 4",
  "0 D5 2, 2 C5 1, 3 B4 1, 4 G#4 2, 6 A4 2, 8 D5 2, 10 B4 2, 12 C5 0.5, 12.5 B4 0.5, 13 C5 3",
  "0 G5 2, 2 D5 1, 3 G5 1, 4 Bb5 2, 6 A5 1, 7 G5 1, 8 F5 2, 10 C5 1, 11 F5 1, 12 A5 2, 14 G5 1, 15 F5 1",
  "0 E5 2, 2 Bb4 1, 3 E5 1, 4 G5 2, 6 F5 1, 7 E5 1, 8 G5 2, 10 E5 1, 11 C5 1, 12 Bb4 2, 14 C5 1, 15 E5 1",
  "0 F5 2, 2 C5 1, 3 F5 1, 4 A5 2, 6 G5 1, 7 F5 1, 8 E5 2, 10 F5 1, 11 G5 1, 12 C5 4",
  "0 D5 2, 2 C5 1, 3 Bb4 1, 4 C5 2, 6 A5 2, 8 G5 1, 9 F5 1, 10 E5 1, 11 G5 1, 12 F5 0.5, 12.5 E5 0.5, 13 F5 3",
  "0 D5 4, 4 F5 4, 8 G5 4, 12 E5 4",
  "0 C#5 4, 4 E5 4, 8 F#5 4, 12 D5 4",
  "0 Bb4 4, 4 G4 2, 6 C5 2, 8 A4 4, 12 Bb4 4",
  "0 C5 2, 2 Bb4 1, 3 A4 1, 4 F#4 2, 6 G4 2, 8 C5 2, 10 A4 2, 12 Bb4 4",
  "0 D5 2, 2 A4 1, 3 D5 1, 4 F5 2, 6 E5 1, 7 D5 1, 8 E5 2, 10 Bb4 1, 11 E5 1, 12 G5 2, 14 F5 1, 15 E5 1",
  "0 F5 2, 2 C5 1, 3 F5 1, 4 A5 2, 6 G5 1, 7 F5 1, 8 G5 2, 10 E5 1, 11 C#5 1, 12 E5 1, 13 G5 1, 14 F5 1, 15 E5 1",
  "0 D5 2, 2 A4 1, 3 D5 1, 4 F5 2, 6 E5 1, 7 D5 1, 8 C#5 2, 10 D5 1, 11 E5 1, 12 A4 4",
  "0 Bb4 2, 2 A4 1, 3 G4 1, 4 A4 2, 6 F5 2, 8 E5 1, 9 D5 1, 10 C#5 1, 11 E5 1, 12 D5 4",
  "0 Bb4 2, 2 D5 1, 3 G5 1, 4 F5 2, 6 E5 2",
  "0 F#4 16, 0.5 A4 16, 1 D5 16",
];

const LEFT = [
  "",
  "",
  "2 E3 1, 3 A3 1, 4 C4 2, 6 B3 1, 7 A3 1, 8 G#3 2, 10 A3 1, 11 B3 1, 12 E3 4",
  "0 F3 2, 2 E3 1, 3 D3 1, 4 E3 2, 6 C4 2, 8 B3 1, 9 A3 1, 10 G#3 1, 11 B3 1, 12 A3 4",
  "0 Bb3 2, 2 G3 2, 4 D3 2, 6 G2 2, 8 A3 2, 10 F3 2, 12 C3 2, 14 F2 2",
  "0 G3 2, 2 E3 2, 4 C3 2, 6 Bb2 2, 8 C3 2, 10 G3 2, 12 G2 2, 14 E3 2",
  "0 F2 4, 4 C3 2, 6 A2 2, 8 C3 2, 10 Bb2 2, 12 A2 4",
  "0 Bb2 2, 2 D3 2, 4 A2 2, 6 F3 2, 8 C3 4, 12 F2 4",
  "0 Bb3 2, 2 F3 1, 3 Bb3 1, 4 D4 2, 6 C4 1, 7 Bb3 1, 8 E3 2, 10 Bb2 1, 11 E3 1, 12 G3 2, 14 F3 1, 15 E3 1",
  "0 A3 2, 2 E3 1, 3 A3 1, 4 C#4 2, 6 B3 1, 7 A3 1, 8 D3 2, 10 A2 1, 11 D3 1, 12 F#3 2, 14 E3 1, 15 D3 1",
  "2 D3 1, 3 G3 1, 4 Bb3 2, 6 A3 1, 7 G3 1, 8 F#3 2, 10 G3 1, 11 A3 1, 12 D3 4",
  "0 Eb3 2, 2 D3 1, 3 C3 1, 4 D3 2, 6 Bb3 2, 8 A3 1, 9 G3 1, 10 F#3 1, 11 A3 1, 12 G3 4",
  "0 F3 2, 2 D3 2, 4 A2 2, 6 D3 2, 8 G3 2, 10 E3 2, 12 Bb2 2, 14 G2 2",
  "0 A2 2, 2 F3 2, 4 C3 2, 6 F2 2, 8 A2 2, 10 C#3 2, 12 E3 2, 14 A2 2",
  "0 F3 4, 4 D3 2, 6 G3 2, 8 E3 4, 12 F3 4",
  "0 G3 2, 2 F3 1, 3 E3 1, 4 C#3 2, 6 D3 2, 8 G3 2, 10 E3 2, 12 F3 4",
  "0 G2 4, 4 A2 4, 8 A2 8",
  "0 D2 16, 0.3 D3 16",
];

const TRILL_BAR = 16;
const trill = () => Array.from({ length: 16 }, (_, i) => `${8 + i / 2} ${i < 14 ? (i % 2 ? "E5" : "F5") : i === 14 ? "D5" : "E5"} 0.5`).join(", ");

export function twoSatellitesCues(): Cue[] {
  const cues: Cue[] = [];
  const scale = VOLUME * LEVEL;
  const voice = (bars: string[], pan: number) =>
    bars.forEach((line, bar) => {
      if (!line) return;
      for (const part of line.split(",")) {
        const [pos, name, len] = part.trim().split(" ");
        const t = bar * BAR + Number(pos) * SIXTEENTH;
        const last = bar === bars.length - 1;
        const dur = last ? 3.2 : Number(len) * SIXTEENTH * 0.94;
        cues.push({ t, dur: dur + RING, fire: (out, at) => harpsichord(out, at, hz(pitch(name) + KEY), dur, 0.16 * scale, pan) });
      }
    });
  voice(RIGHT.map((line, bar) => (bar === TRILL_BAR ? `${line}, ${trill()}` : line)), 0.3);
  voice(LEFT, -0.3);
  return cues;
}

export const twoSatellites = cueTrack(twoSatellitesCues);
