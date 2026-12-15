import { AudioEngine } from "../../vendor/pulsegrid/audio";
import { renderSong, SONGS } from "../../vendor/pulsegrid/songs";
import { unseal } from "../../secrets/places";
import { LEVEL as MOON_LEVEL, SCALE, TUNE } from "../../worlds/moon/sound";
import { LEVEL as STATION_LEVEL, TAPE, TRIM } from "../../worlds/station/sound";
import { band, beatAt, pentatonic, semitone, VOLUME } from "../party/band";
import { compose as composeParty } from "../party/slots";
import { bpm, cycleSeconds, timeAt } from "../party/timeline";
import { bassNote, type Patch } from "./bass";
import { noteTrack, type Note, type Track } from "./notes";

type Part = Omit<Note, "t"> & { at?: number };
interface Step {
  bar: number;
  step: number;
}
type Layer = (s: Step) => readonly Part[] | null | false;

function compose(tempo: number, bars: number, layers: readonly Layer[], level = 1): Note[] {
  const sec = 60 / tempo / 4;
  const notes: Note[] = [];
  for (let i = 0; i < bars * 16; i++) {
    const s = { bar: Math.floor(i / 16), step: i % 16 };
    for (const layer of layers)
      for (const { at = 0, ...p } of layer(s) || []) notes.push({ ...p, gain: p.gain * VOLUME * level, t: i * sec + at });
  }
  return notes;
}

const tones = (chord: readonly number[], octave: number, o: Omit<Part, "freq">) => chord.map((s) => ({ ...o, freq: semitone(s, octave) }));
const within = (bar: number, ...spans: [number, number][]) => spans.some(([a, b]) => bar >= a && bar < b);
const tune = (melody: readonly (readonly number[])[], from: number, every: number, o: Omit<Part, "freq">, octave = 1): Layer => ({ bar, step }) => {
  const d = melody[bar - from]?.[step / every];
  return step % every === 0 && d !== undefined && d >= 0 ? [{ ...o, freq: pentatonic(d, octave) }] : null;
};

const SHIFT_CHORDS = [[3, 7, 10], [0, 3, 7], [8, 12, 15], [10, 14, 17]];
const SHIFT_ROOTS = [3, 0, 8, 10];
const SHIFT_BELLS = [[1, 2, 3, -1], [4, 3, 2, -1], [1, 2, 3, 4], [5, -1, 4, 3], [3, 2, 1, 2], [2, -1, -1, -1], [6, 5, 4, -1], [5, 4, 3, -1], [1, 2, 3, 2], [1, -1, -1, -1]];

const SHIFT_LINE = [[[3, 2.5], [10, 1.5]], [[12, 2], [7, 2]], [[8, 2.5], [15, 1.5]], [[10, 2], [5, 1], [2, 1]]];
const SHIFT_SWELL = [0.55, 0.75, 1.1, 1.1, 1.1, 1.1, 0.7, 0.7, 0.7, 0.7, 0.7, 0.7];
const SHIFT_BASS: Patch = {
  layers: [
    { type: "sawtooth", ratio: 1, level: 0.45, cents: -9 },
    { type: "sawtooth", ratio: 1, level: 0.45, cents: 8 },
    { type: "sine", ratio: 0.5, level: 0.8 },
  ],
  cutoff: 320,
  open: 950,
  q: 4.5,
  close: 0.4,
  attack: 0.035,
  release: 0.09,
  glide: 0.07,
};

const shiftBass = (bar: number, level: number) => {
  const beat = bar / 4;
  const notes: Note[] = [];
  let from: number | undefined;
  for (let b = 0; b < 12; b++) {
    let at = b * bar;
    const steps = SHIFT_LINE[b % 4].map(([s, beats]) => {
      const step = { t: at, freq: semitone(s, -2), dur: beats * beat, gain: SHIFT_SWELL[b] };
      at += beats * beat;
      return step;
    });
    notes.push(bassNote(SHIFT_BASS, steps, 0.08 * VOLUME * level, from));
    from = steps[steps.length - 1].freq;
  }
  notes.push(bassNote(SHIFT_BASS, [{ t: 12 * bar, freq: semitone(3, -2), dur: 3.6 }], 0.08 * VOLUME * level, from));
  return notes;
};

const SHIFT_LEVEL = 0.885;

export const nightShiftNotes = () => {
  const bar = (60 / 72) * 4;
  const chord = (b: number) => SHIFT_CHORDS[b % 4];
  const bell: Layer = (s) => {
    const n = tune(SHIFT_BELLS, 2, 4, { dur: 1.3, gain: 0.09, type: "sine" })(s);
    return n && [...n, ...n.map((p) => ({ ...p, freq: p.freq * 3, dur: 0.5, gain: 0.015 }))];
  };
  return compose(72, 13, [
    ({ bar: b, step }) => step === 0 && tones(b < 12 ? chord(b) : SHIFT_CHORDS[0], -1, { dur: b < 12 ? bar * 1.1 : 4, gain: 0.15, type: "sine", attack: 0.8 }),
    ({ bar: b, step }) => b < 12 && (step === 0 || step === 8) && [{ freq: semitone(SHIFT_ROOTS[b % 4], -1), dur: 1.4, gain: 0.14, type: "sine" }],
    bell,
    ({ bar: b, step }) => within(b, [4, 12]) && step % 4 === 2 && [{ freq: 9000, dur: 0.03, gain: 0.08, type: "noise" }],
    ({ bar: b, step }) => within(b, [6, 12]) && step % 2 === 1 && [{ freq: semitone(chord(b)[((step - 1) / 2) % 3], 2), dur: 0.25, gain: 0.025, type: "sine" }],
    ({ bar: b, step }) => b === 12 && step === 0 && [{ freq: pentatonic(1, 1), dur: 3.2, gain: 0.09, type: "sine" }],
  ], SHIFT_LEVEL).concat(shiftBass(bar, SHIFT_LEVEL));
};
export const nightShift = noteTrack(nightShiftNotes);

export const partyNotes = () => {
  const layers = composeParty([band]).layers;
  const step = 60 / bpm(0) / 4;
  const notes: Note[] = [];
  for (let i = 0; i * step < cycleSeconds(0); i++) {
    const beat = beatAt(i, timeAt(i * step, false));
    for (const l of layers)
      for (const { at, ...n } of l.play(beat) ?? []) if (n.gain * l.gain > 0) notes.push({ ...n, type: n.type ?? "sine", gain: n.gain * l.gain * VOLUME, t: i * step + at });
  }
  return notes;
};
export const party = noteTrack(partyNotes);

const MOON = [0, 4, 7, 12, 7, 4, 2, 5, 9, 14, 9, 5, 0, 7, 12, 19];
export const moonTune = noteTrack(() => MOON.map((n, i) => ({ t: i * 0.22, freq: 440 * 2 ** ((n - 9) / 12), dur: 0.2, gain: 0.163, type: "triangle", attack: 0.02 })));

export const henge = noteTrack(() => {
  const peak = 0.3 * MOON_LEVEL * 10 ** (TUNE.db / 20);
  return TUNE.steps.map((n, i) => {
    const f = TUNE.root * 2 ** (SCALE[n] / 12);
    return { t: i * TUNE.gap, freq: f * 1.25, to: f, dur: 0.6, gain: peak, type: "sine", attack: 0.006 };
  });
});

export const tape = noteTrack(() => {
  const trim = (cue: keyof typeof TRIM) => STATION_LEVEL * 10 ** (TRIM[cue] / 20);
  return TAPE.steps.flatMap((n, i): Note[] => {
    const t = i * TAPE.gap + n * TAPE.lean;
    if (i % 3 !== 2) return [{ t, freq: 880, dur: 0.086, gain: 0.04 * trim("beep"), type: "square", attack: 0.006 }];
    return [
      { t, freq: 1050, to: 1950, dur: 0.166, gain: 0.06 * trim("chirp"), type: "sine", attack: 0.006 },
      { t: t + 0.17, freq: 1500, to: 1100, dur: 0.146, gain: 0.05 * trim("chirp"), type: "sine", attack: 0.006 },
    ];
  });
});

export const ROWS = 14;
export const COL_S = 0.07;

export function glyphs(text: string, rows = ROWS): boolean[][] {
  const c = new OffscreenCanvas(text.length * rows, rows);
  const g = c.getContext("2d")!;
  g.font = `bold ${rows}px monospace`;
  g.textBaseline = "top";
  g.fillStyle = "#fff";
  g.fillText(text.toUpperCase(), 0, 0);
  const width = Math.ceil(g.measureText(text.toUpperCase()).width);
  const px = g.getImageData(0, 0, Math.max(width, 1), rows).data;
  return Array.from({ length: width }, (_, x) => Array.from({ length: rows }, (_, y) => px[(y * width + x) * 4 + 3] > 100));
}

export function playSpectrum(out: AudioNode, cols: boolean[][]) {
  const ctx = out.context;
  const t0 = ctx.currentTime + 0.05;
  for (let r = 0; r < ROWS; r++) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = 1800 + (ROWS - r) * 220;
    g.gain.setValueAtTime(0, t0);
    cols.forEach((col, c) => g.gain.setValueAtTime(col[r] ? 0.012 : 0, t0 + c * COL_S));
    g.gain.setValueAtTime(0, t0 + cols.length * COL_S);
    o.connect(g).connect(out);
    o.start(t0);
    o.stop(t0 + cols.length * COL_S + 0.05);
  }
  return t0 + cols.length * COL_S + 0.1;
}

export const lookCloser: Track = async (out) => {
  const end = playSpectrum(out, glyphs(await unseal("spectrum")));
  return { left: () => end - out.context.currentTime, stop: () => {} };
};

export const backbeat =
  (id: string): Track =>
  async (out) => {
    const s = SONGS.find((x) => x.id === id);
    if (!s) throw new Error(`No backbeat song ${id}`);
    const engine = new AudioEngine();
    const level = engine.musicBus.gain.value * out.gain.value;
    const r = renderSong(s);
    const end = engine.now + 0.1 + r.duration + 0.6;
    engine.playTimeline(r.events, engine.now + 0.1);
    engine.musicBus.gain.cancelScheduledValues(0);
    engine.musicBus.gain.value = level;
    const hide = () => (document.hidden ? engine.suspend() : engine.resume());
    document.addEventListener("visibilitychange", hide);
    return {
      left: () => end - engine.now,
      stop: () => {
        document.removeEventListener("visibilitychange", hide);
        engine.close();
      },
    };
  };
