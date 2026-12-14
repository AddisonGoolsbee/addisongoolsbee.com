import { quantumStart } from "../../engine/audio/oscillator";
import { playBass, type Bass } from "./bass";

export interface Note {
  t: number;
  freq: number;
  dur: number;
  gain: number;
  type: OscillatorType | "noise";
  to?: number;
  attack?: number;
  release?: number;
  vibrato?: readonly [rate: number, cents: number];
  fm?: readonly [ratio: number, index: number, tau: number];
  bass?: Bass;
}

export interface Playing {
  left(): number;
  stop(): void;
}

export type Track = (out: GainNode) => Promise<Playing>;

const LOOKAHEAD = 0.3;
const PUMP_MS = 60;
const LEAD_IN = 0.08;

let noise: AudioBuffer | null = null;

function noiseOf(ctx: BaseAudioContext) {
  if (noise?.sampleRate === ctx.sampleRate) return noise;
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return noise;
}

function modulate(o: OscillatorNode, at: number, dur: number, rate: number, depth: number, tau?: number) {
  const ctx = o.context;
  const m = ctx.createOscillator();
  const d = ctx.createGain();
  m.frequency.value = rate;
  d.gain.value = depth;
  if (tau) d.gain.setTargetAtTime(0, at, tau);
  m.connect(d).connect(o.frequency);
  m.start(quantumStart(ctx, at));
  m.stop(at + dur + 0.05);
  m.onended = () => d.disconnect();
}

export function sound(out: AudioNode, n: Note, at: number) {
  if (n.bass) return playBass(out, n.bass, at, n.gain);
  const ctx = out.context;
  const g = ctx.createGain();
  const attack = n.attack ?? (n.type === "noise" ? 0.008 : 0.005);
  g.gain.value = 0;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(n.gain, at + attack);
  if (n.release) g.gain.setValueAtTime(n.gain, at + Math.max(attack, n.dur - n.release));
  g.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(n.dur, attack + 0.01));
  g.connect(out);
  let src: AudioScheduledSourceNode;
  if (n.type === "noise") {
    const b = ctx.createBufferSource();
    b.buffer = noiseOf(ctx);
    b.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.setValueAtTime(n.freq, at);
    if (n.to) f.frequency.exponentialRampToValueAtTime(n.to, at + n.dur);
    b.connect(f).connect(g);
    src = b;
  } else {
    const o = ctx.createOscillator();
    o.type = n.type;
    o.frequency.value = n.freq;
    if (n.to) {
      o.frequency.setValueAtTime(n.freq, at);
      o.frequency.exponentialRampToValueAtTime(n.to, at + n.dur);
    }
    if (n.vibrato) modulate(o, at, n.dur, n.vibrato[0], n.freq * (2 ** (n.vibrato[1] / 1200) - 1));
    if (n.fm) modulate(o, at, n.dur, n.freq * n.fm[0], n.freq * n.fm[1], n.fm[2]);
    o.connect(g);
    src = o;
  }
  src.start(n.type === "noise" ? at : quantumStart(ctx, at));
  src.stop(at + n.dur + 0.05);
  src.onended = () => g.disconnect();
}

export const length = (notes: readonly Note[]) => Math.max(0, ...notes.map((n) => n.t + n.dur));

export function playNotes(out: AudioNode, notes: readonly Note[]): Playing {
  const ctx = out.context;
  const sorted = [...notes].sort((a, b) => a.t - b.t);
  const start = ctx.currentTime + LEAD_IN;
  let i = 0;
  const pump = () => {
    const horizon = ctx.currentTime + LOOKAHEAD - start;
    while (i < sorted.length && sorted[i].t <= horizon) {
      const n = sorted[i++];
      sound(out, n, Math.max(start + n.t, ctx.currentTime + 0.005));
    }
    if (i >= sorted.length) clearInterval(timer);
  };
  const timer = setInterval(pump, PUMP_MS);
  pump();
  const end = start + length(sorted) + 0.2;
  return { left: () => end - ctx.currentTime, stop: () => clearInterval(timer) };
}

export const noteTrack =
  (notes: () => readonly Note[]): Track =>
  async (out) =>
    playNotes(out, notes());
