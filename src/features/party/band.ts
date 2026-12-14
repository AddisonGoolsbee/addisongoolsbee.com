import type { Beat, MusicSlot, Note, PartyFeature, PartyTime } from "./slots";
import { stageIndex } from "./timeline";

const SCALE = [0, 3, 5, 7, 10];
const ROOTS = [0, 8, 3, 10];
const TRIAD = [
  [0, 3, 7],
  [8, 12, 15],
  [3, 7, 10],
  [10, 14, 17],
];
const A = 220;

export const semitone = (s: number, octave = 0) => A * 2 ** (s / 12 + octave);
export const pentatonic = (degree: number, octave = 0) => {
  const d = Math.floor(degree);
  return semitone(SCALE[((d % 5) + 5) % 5] + 12 * Math.floor(d / 5), octave);
};

export function beatAt(index: number, time: PartyTime): Beat {
  const bar = Math.floor(index / 16);
  const chord = TRIAD[bar % 4];
  return { index, bar, step: index % 16, chord, time, note: pentatonic };
}

const at = (time: PartyTime, from: number) => stageIndex(time.stage) >= from;
const hash = (n: number) => (((Math.sin(n * 91.7) * 47453.13) % 1) + 1) % 1;

const layers: MusicSlot[] = [
  {
    id: "pad",
    play: (b) => (b.step === 0 ? b.chord.map((s) => ({ freq: semitone(s, -1), at: 0, dur: 1.9, gain: 0.17, type: "triangle", attack: 0.4 })) : null),
  },
  {
    id: "hat",
    play: (b) => (!b.time.reduced && b.step % 4 === 2 ? [{ freq: 8000, at: 0, dur: 0.04, gain: 0.17, type: "noise" }] : null),
  },
  {
    id: "kick",
    play: (b) => (!b.time.reduced && at(b.time, 1) && b.step % 4 === 0 && b.time.stage !== "nova" ? [{ freq: 140, to: 45, at: 0, dur: 0.24, gain: 0.5, type: "sine" }] : null),
  },
  {
    id: "clap",
    play: (b) => (!b.time.reduced && at(b.time, 2) && (b.step === 4 || b.step === 12) ? [{ freq: 1500, at: 0, dur: 0.12, gain: 0.16, type: "noise" }] : null),
  },
  {
    id: "bass",
    play: (b) => {
      if (b.time.reduced ? b.step !== 0 : !at(b.time, 2) || ![0, 3, 6, 8, 11, 14].includes(b.step)) return null;
      return [{ freq: semitone(ROOTS[b.bar % 4], -2), at: 0, dur: b.time.reduced ? 1.6 : 0.18, gain: b.time.reduced ? 0.05 : 0.11, type: "sawtooth" }];
    },
  },
  {
    id: "arp",
    play: (b) => {
      if (b.time.reduced ? b.step % 4 !== 0 : !at(b.time, 3)) return null;
      const s = b.chord[b.step % 3] + (b.step % 6 < 3 ? 0 : 12);
      return [{ freq: semitone(s, 1), at: 0, dur: 0.1, gain: b.time.reduced ? 0.025 : 0.045, type: "triangle" }];
    },
  },
  {
    id: "lead",
    play: (b) => {
      if (b.time.reduced || !at(b.time, 4) || b.step % 2 || hash(b.index + b.time.level * 31) < 0.45) return null;
      return [{ freq: pentatonic(Math.floor(hash(b.index * 3.1 + b.bar) * 8), 1), at: 0, dur: 0.14, gain: 0.035, type: "square" }];
    },
  },
  {
    id: "riser",
    play: (b) => (!b.time.reduced && b.time.stage === "vortex" && b.step === 0 ? [{ freq: 300 + 900 * b.time.progress, to: 5000, at: 0, dur: 1.8, gain: 0.06, type: "noise" }] : null),
  },
  {
    id: "crash",
    play: (b) =>
      !b.time.reduced && b.time.stage === "nova" && b.step === 0 && b.time.progress < 0.3 ? [{ freq: 6000, to: 2000, at: 0, dur: 1.4, gain: 0.2, type: "noise" }] : null,
  },
];

export const band: PartyFeature = { id: "party:band", order: -100, music: layers };

export interface Voice {
  tone(freq: number, o: { dur: number; type: OscillatorType; gain: number; to?: number; attack?: number; at: number }): void;
  noise(o: { dur: number; gain: number; freq: number; to?: number; at: number }): void;
}

export const VOLUME = 0.272;

export const knock = (voice: Voice, freq: number, speed: number) => voice.tone(freq, { dur: 0.09, type: "triangle", gain: Math.min(2.7, speed / 4.1), at: 0 });

export const ding = (voice: Voice, index: number) => voice.tone(660 + 220 * (index % 5), { dur: 0.12, type: "sine", gain: 0.95, at: 0 });

export function playNote(voice: Voice, n: Note, gain: number, offset: number, rate = 1) {
  const g = n.gain * gain;
  if (!(g > 0) || !(n.freq > 0)) return;
  const when = Math.max(0, offset + n.at / rate);
  const dur = n.dur / rate;
  const to = n.to && n.to * rate;
  if (n.type === "noise") voice.noise({ dur, gain: g, freq: n.freq * rate, to, at: when });
  else voice.tone(n.freq * rate, { dur, type: n.type ?? "sine", gain: g, to, attack: n.attack, at: when });
}
