import { noteTrack, type Note } from "../../jukebox/notes";
import { NOTES } from "../house/chimes";

export const BPM = 92;
export const BEAT = 60 / BPM;
export const STEP = BEAT / 4;
export const BAR = BEAT * 4;

export type Hit = { t: number } & ({ voice: "chime"; note: number; gain: number } | { voice: "drip" | "rattle" | "shh" | "clap" });

export interface Section {
  length: number;
  claps: number[];
  band: Hit[];
}

const CHORDS: Record<string, number[]> = { C: [0, 2], Am: [0, 4], F: [4, 5], G: [1, 3] };
const A_TUNE = [
  [2, -1, 3, -1, 4, -1, 3, -1],
  [5, -1, 4, -1, 3, -1, 2, -1],
  [1, -1, 2, -1, 3, -1, 4, 3],
  [2, -1, 1, -1, -1, -1, -1, -1],
];
const HOME = [2, -1, 1, -1, 0, -1, -1, -1];
const B_TUNE = [
  [4, -1, -1, -1, 5, -1, -1, -1],
  [3, -1, -1, -1, 2, -1, 3, -1],
  [4, -1, -1, -1, 3, -1, 2, -1],
  [1, -1, -1, -1, -1, -1, -1, -1],
];
const BACKBEAT = [4, 12];
const PUSH = [4, 12, 14];

interface Bar {
  chord: string;
  tune: number[];
  claps: number[];
}

const a = (home: boolean): Bar[] => ["C", "Am", "F", "G"].map((chord, i) => ({ chord, tune: i === 3 && home ? HOME : A_TUNE[i], claps: BACKBEAT }));
const b = (): Bar[] => ["F", "C", "Am", "G"].map((chord, i) => ({ chord, tune: B_TUNE[i], claps: i % 2 ? PUSH : BACKBEAT }));
const chime = (t: number, note: number, gain: number): Hit => ({ t, voice: "chime", note, gain });

function phrase(list: Bar[], o: { rattle: boolean; swell: boolean }): Section {
  const band: Hit[] = [];
  const claps: number[] = [];
  list.forEach((bar, i) => {
    const t0 = i * BAR;
    band.push({ t: t0, voice: "drip" }, { t: t0 + 8 * STEP, voice: "drip" });
    CHORDS[bar.chord].forEach((n, k) => band.push(chime(t0 + k * 0.04, n, 0.022)));
    bar.tune.forEach((n, k) => n >= 0 && band.push(chime(t0 + k * 2 * STEP, n, 0.045)));
    if (o.rattle) for (const s of [6, 14]) band.push({ t: t0 + s * STEP, voice: "rattle" });
    for (const s of bar.claps) claps.push(t0 + s * STEP);
  });
  if (o.swell) band.push({ t: (list.length - 1) * BAR + 12 * STEP, voice: "shh" });
  return { length: list.length * BAR, claps, band };
}

function intro(): Section {
  const band: Hit[] = [0, 2, 4, 6].map((beat) => ({ t: beat * BEAT, voice: "drip" }) as Hit);
  band.push(chime(0, 0, 0.022), chime(0.04, 2, 0.022), { t: BAR + 12 * STEP, voice: "shh" });
  return { length: 2 * BAR, claps: [], band };
}

function ending(): Section {
  const band: Hit[] = [0, 2, 3, 5].map((n, k) => chime(k * 0.07, n, 0.045 - k * 0.005));
  band.push({ t: 0, voice: "drip" });
  return { length: 2 * BAR, claps: [4 * STEP], band };
}

export const SECTIONS: readonly Section[] = [
  intro(),
  phrase(a(false), { rattle: false, swell: false }),
  phrase(a(true), { rattle: true, swell: true }),
  phrase(b(), { rattle: true, swell: false }),
  phrase(b(), { rattle: true, swell: true }),
  phrase(a(false), { rattle: true, swell: false }),
  phrase(a(true), { rattle: false, swell: true }),
  ending(),
];

export const PIECE_SECONDS = SECTIONS.reduce((s, x) => s + x.length, 0);

const LEVEL = 0.59;
export const SOFT = 0.58;

export function notesOf(h: Hit, at: number, level = LEVEL): Note[] {
  switch (h.voice) {
    case "chime": {
      const f = NOTES[h.note];
      return [
        { t: at, freq: f, dur: 2.8, gain: h.gain * level, type: "sine", attack: 0.004 },
        { t: at, freq: f * 2.76, dur: 1.1, gain: h.gain * 0.28 * level, type: "sine", attack: 0.002 },
      ];
    }
    case "drip":
      return [
        { t: at, freq: 1480, to: 1180, dur: 0.16, gain: 0.13 * level, type: "sine" },
        { t: at + 0.01, freq: 2960, dur: 0.06, gain: 0.037 * level, type: "sine" },
      ];
    case "rattle":
      return [
        { t: at, freq: 2350, dur: 0.05, gain: 0.178 * level, type: "triangle", attack: 0.002 },
        { t: at + 0.06, freq: 2600, dur: 0.05, gain: 0.142 * level, type: "triangle", attack: 0.002 },
      ];
    case "shh":
      return [{ t: at, freq: 3800, to: 3000, dur: 0.7, gain: 0.425 * level, type: "noise", attack: 0.008 }];
    case "clap":
      return [
        { t: at, freq: 1300, dur: 0.08, gain: 0.5 * level, type: "noise", attack: 0.002 },
        { t: at + 0.011, freq: 1900, dur: 0.05, gain: 0.3 * level, type: "noise", attack: 0.002 },
      ];
  }
}

export function pieceNotes(level = LEVEL, claps = true): Note[] {
  const notes: Note[] = [];
  let start = 0;
  for (const s of SECTIONS) {
    for (const h of s.band) notes.push(...notesOf(h, start + h.t, level));
    if (claps) for (const c of s.claps) notes.push(...notesOf({ t: c, voice: "clap" }, start + c, level));
    start += s.length;
  }
  return notes;
}

export const quietPiece = noteTrack(() => pieceNotes());
