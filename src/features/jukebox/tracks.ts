import { AudioEngine } from "../../vendor/pulsegrid/audio";
import { renderSong, SONGS } from "../../vendor/pulsegrid/songs";
import { unseal } from "../../secrets/places";
import { LEVEL as MOON_LEVEL, SCALE, TUNE } from "../../worlds/moon/sound";
import { LEVEL as STATION_LEVEL, TAPE, TRIM } from "../../worlds/station/sound";
import { band, beatAt, pentatonic, semitone, VOLUME } from "../party/band";
import { compose as composeParty } from "../party/slots";
import { bpm, cycleSeconds, timeAt } from "../party/timeline";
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

const ORBIT_CHORDS = [[0, 3, 7], [7, 10, 14], [8, 12, 15], [10, 14, 17]];
const ORBIT_ROOTS = [0, 7, 8, 10];
const ORBIT_LEAD = [[0, 2, 3, 2], [4, -1, 3, 2], [2, 3, 4, 5], [4, -1, -1, -1], [5, 4, 3, 2], [3, -1, 2, 1], [0, 1, 2, 4], [0, -1, -1, -1]];

export const lowOrbitNotes = () => {
  const bar = (60 / 90) * 4;
  const chord = (b: number) => ORBIT_CHORDS[b % 4];
  return compose(90, 17, [
    ({ bar: b, step }) => step === 0 && (b < 16 ? tones(chord(b), -1, { dur: bar * 1.05, gain: 0.15, type: "triangle", attack: 0.5 }) : tones(ORBIT_CHORDS[0], -1, { dur: 4, gain: 0.15, type: "triangle", attack: 0.3 })),
    ({ bar: b, step }) => within(b, [2, 16]) && step % 2 === 0 && [{ freq: semitone(chord(b)[(step / 2) % 3] + ((step / 2) % 6 < 3 ? 0 : 12), 1), dur: 0.22, gain: 0.045, type: "triangle" }],
    ({ bar: b, step }) => within(b, [4, 16]) && (step === 0 || step === 10) && [{ freq: semitone(ORBIT_ROOTS[b % 4], -1), dur: 0.5, gain: 0.16, type: "triangle" }],
    ({ bar: b, step }) => within(b, [4, 16]) && step % 4 === 2 && [{ freq: 7000, dur: 0.04, gain: 0.12, type: "noise" }],
    ({ bar: b, step }) => within(b, [8, 16]) && step % 8 === 0 && [{ freq: 130, to: 45, dur: 0.26, gain: 0.42, type: "sine" }],
    tune(ORBIT_LEAD, 8, 4, { dur: 0.55, gain: 0.08, type: "sine" }),
    ({ bar: b, step }) => b === 16 && step === 0 && [{ freq: pentatonic(0, 1), dur: 2.6, gain: 0.08, type: "sine" }],
  ]);
};
export const lowOrbit = noteTrack(lowOrbitNotes);

const HOP_CHORDS = [[0, 3, 7], [8, 12, 15], [3, 7, 10], [10, 14, 17]];
const HOP_ROOTS = [0, 8, 3, 10];
const HOP_LEAD = [
  [0, -1, 2, 3, 4, 3, 2, -1],
  [1, -1, 1, 2, 3, -1, 2, 1],
  [2, -1, 4, 5, 4, -1, 3, 2],
  [3, 2, 1, -1, 1, 2, 3, -1],
  [5, -1, 4, 5, 6, 5, 4, -1],
  [3, -1, 3, 4, 5, -1, 4, 3],
  [2, 3, 4, -1, 4, 3, 2, 1],
  [0, -1, -1, -1, -1, -1, -1, -1],
];

export const cometHopNotes = () => {
  const bar = (60 / 124) * 4;
  const chord = (b: number) => HOP_CHORDS[b % 4];
  const groove = (b: number) => within(b, [4, 16], [20, 24]);
  return compose(124, 25, [
    ({ bar: b, step }) => step === 0 && tones(b < 24 ? chord(b) : HOP_CHORDS[0], -1, { dur: b < 24 ? bar : 2.6, gain: 0.17, type: "triangle", attack: 0.2 }),
    ({ bar: b, step }) => b < 24 && step % 4 === 2 && [{ freq: 8000, dur: 0.04, gain: 0.17, type: "noise" }],
    ({ bar: b, step }) => (groove(b) || b === 24) && step % 4 === 0 && (b < 24 || step === 0) && [{ freq: 140, to: 45, dur: 0.24, gain: 0.5, type: "sine" }],
    ({ bar: b, step }) => groove(b) && (step === 4 || step === 12) && [{ freq: 1500, dur: 0.12, gain: 0.16, type: "noise" }],
    ({ bar: b, step }) => groove(b) && step % 2 === 0 && [{ freq: semitone(HOP_ROOTS[b % 4], step % 4 === 2 ? -1 : -2), dur: 0.16, gain: 0.11, type: "sawtooth" }],
    ({ bar: b, step }) => within(b, [2, 24]) && step % 2 === 1 && [{ freq: semitone(chord(b)[((step - 1) / 2) % 3] + (step >= 8 ? 12 : 0), 1), dur: 0.1, gain: 0.04, type: "triangle" }],
    tune(HOP_LEAD, 8, 2, { dur: 0.16, gain: 0.04, type: "square" }),
    tune(HOP_LEAD.slice(4), 20, 2, { dur: 0.16, gain: 0.04, type: "square" }),
    ({ bar: b, step }) => within(b, [16, 20]) && step === 8 && tones([chord(b)[0], chord(b)[2]], 0, { dur: 0.9, gain: 0.05, type: "sine", attack: 0.2 }),
    ({ bar: b, step }) => b === 19 && step === 0 && [{ freq: 300, to: 5000, dur: bar, gain: 0.06, type: "noise" }],
    ({ bar: b, step }) => (b === 8 || b === 20 || b === 24) && step === 0 && [{ freq: 6000, to: 2000, dur: 1.4, gain: 0.2, type: "noise" }],
  ], 0.8);
};
export const cometHop = noteTrack(cometHopNotes);

const SHIFT_CHORDS = [[3, 7, 10], [0, 3, 7], [8, 12, 15], [10, 14, 17]];
const SHIFT_ROOTS = [3, 0, 8, 10];
const SHIFT_BELLS = [[1, 2, 3, -1], [4, 3, 2, -1], [1, 2, 3, 4], [5, -1, 4, 3], [3, 2, 1, 2], [2, -1, -1, -1], [6, 5, 4, -1], [5, 4, 3, -1], [1, 2, 3, 2], [1, -1, -1, -1]];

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
  ], 0.72);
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
  async () => {
    const s = SONGS.find((x) => x.id === id);
    if (!s) throw new Error(`No backbeat song ${id}`);
    const engine = new AudioEngine();
    const r = renderSong(s);
    const end = engine.now + 0.1 + r.duration + 0.6;
    engine.playTimeline(r.events, engine.now + 0.1);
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
