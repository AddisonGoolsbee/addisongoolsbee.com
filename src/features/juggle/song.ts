export const JUGGLE_SONG = "juggle-jig";

export interface Note {
  t: number;
  freq: number;
  dur: number;
  gain: number;
  type: OscillatorType | "noise";
  to?: number;
  attack?: number;
}

const BPM = 132;
const EIGHTH = 60 / BPM / 2;
const BAR = EIGHTH * 6;
const ROOT = 293.66;
const PENTA = [0, 2, 4, 7, 9];
const tone = (degree: number, octave = 0) => ROOT * 2 ** ((PENTA[((degree % 5) + 5) % 5] + 12 * (octave + Math.floor(degree / 5))) / 12);

const ARCS = [
  [0, 2, 4, 3, 1, 0],
  [1, 3, 5, 4, 2, 1],
  [2, 4, 6, 5, 3, 2],
  [4, 6, 8, 7, 5, 3],
  [3, 5, 7, 6, 4, 2],
  [1, 3, 5, 4, 2, 0],
  [0, 2, 4, 6, 5, 4],
  [2, 1, 0, -1, -1, -1],
];
const ROOTS = [0, 3, 4, 2, 3, 1, 4, 0];

export function juggleSongNotes(): Note[] {
  const notes: Note[] = [];
  for (let pass = 0; pass < 2; pass++) {
    for (let bar = 0; bar < ARCS.length; bar++) {
      const at = (pass * ARCS.length + bar) * BAR;
      ARCS[bar].forEach((d, i) => {
        if (d < 0) return;
        notes.push({ t: at + i * EIGHTH, freq: tone(d, 1), dur: EIGHTH * (i === 2 ? 1.6 : 0.9), gain: 0.07, type: pass ? "square" : "triangle", attack: 0.01 });
      });
      for (const beat of [0, 3]) notes.push({ t: at + beat * EIGHTH, freq: tone(ROOTS[bar], -1), dur: EIGHTH * 2.4, gain: 0.14, type: "triangle" });
      for (const beat of [2, 5]) notes.push({ t: at + beat * EIGHTH, freq: 2400, dur: 0.05, gain: 0.05, type: "noise" });
      if (pass) notes.push({ t: at, freq: tone(ROOTS[bar] + 2, 0), dur: BAR, gain: 0.04, type: "sine", attack: 0.2 });
    }
  }
  notes.push({ t: 2 * ARCS.length * BAR, freq: tone(0, 1), dur: 1.6, gain: 0.08, type: "sine" });
  return notes;
}

export const juggleSong = { id: JUGGLE_SONG, title: "Juggle Jig", notes: juggleSongNotes };
