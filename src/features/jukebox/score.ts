import type { Note } from "./notes";

const LETTERS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function midi(name: string) {
  const m = /^([A-G])(#|b)?(\d)$/.exec(name);
  if (!m) throw new Error(`Bad pitch ${name}`);
  return LETTERS[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + 12 * (Number(m[3]) + 1);
}

export const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

export interface Hit {
  beat: number;
  len: number;
  pitch: number;
}

export function line(score: string, meter: number, from = 0): Hit[] {
  const hits: Hit[] = [];
  let beat = from;
  score
    .trim()
    .split("|")
    .forEach((bar, i) => {
      const start = beat;
      for (const tok of bar.trim().split(/\s+/)) {
        const [p, l] = tok.split(":");
        const len = Number(l);
        if (!(len > 0)) throw new Error(`Bad length in ${tok}`);
        if (p !== "r") hits.push({ beat, len, pitch: midi(p) });
        beat += len;
      }
      if (Math.abs(beat - start - meter) > 1e-9) throw new Error(`Bar ${i + 1} of "${score.slice(0, 24)}" has ${beat - start} beats`);
    });
  return hits;
}

export function clock(bpm: (beat: number) => number, beats: number) {
  const STEP = 1 / 48;
  const at = [0];
  for (let i = 0; i * STEP <= beats + 4; i++) at.push(at[i] + (60 / bpm(i * STEP)) * STEP);
  return (b: number) => {
    const x = b / STEP;
    const i = Math.floor(x);
    return at[i] + (at[i + 1] - at[i]) * (x - i);
  };
}

export const swung = (b: number) => {
  const i = Math.floor(b + 1e-9);
  const f = b - i;
  return i + (f < 0.5 ? (f * 4) / 3 : 2 / 3 + ((f - 0.5) * 2) / 3);
};

export type Voice = (freq: number, seconds: number) => Note[];

export interface Part {
  hits: readonly Hit[];
  voice: Voice;
  gain: number;
}

export function perform(parts: readonly Part[], time: (beat: number) => number, wow: (t: number) => number, level: number): Note[] {
  const notes: Note[] = [];
  for (const { hits, voice, gain } of parts)
    for (const h of hits) {
      const t = time(h.beat);
      const bend = 2 ** (wow(t) / 1200);
      for (const n of voice(hz(h.pitch), time(h.beat + h.len) - t))
        notes.push({ ...n, t: t + n.t, gain: n.gain * gain * level, freq: n.freq * bend, to: n.to && n.to * bend });
    }
  return notes.sort((a, b) => a.t - b.t);
}
