import { bassNote, type Patch } from "./bass";
import { noteTrack, type Note } from "./notes";
import { clock, hz, line, midi, perform, swung, type Hit, type Voice } from "./score";

const wobble = (cents: number, rate: number) => (t: number) => cents * Math.sin(2 * Math.PI * rate * t);
const hits = (pitches: readonly string[], beat: number, len: number): Hit[] => pitches.map((p) => ({ beat, len, pitch: midi(p) }));

const tine: Voice = (f, s) => [
  { t: 0, type: "sine", freq: f, dur: Math.min(3.2, Math.max(1.6, s + 1.4)), gain: 1, attack: 0.003, fm: [5.93, 1.3, 0.035] },
  { t: 0, type: "sine", freq: f * 2, dur: 0.45, gain: 0.16, attack: 0.003 },
];
const comb: Voice = (f) => [{ t: 0, type: "sine", freq: f, dur: 2.4, gain: 1, attack: 0.004, fm: [2, 0.9, 0.12] }];

const ORBIT_CHORDS: Record<string, [string, string, string, string]> = {
  D: ["D3", "F#4", "A4", "D5"],
  "E/D": ["D3", "E4", "G#4", "B4"],
  Bm: ["B2", "D4", "F#4", "B4"],
  E7: ["E3", "D4", "G#4", "B4"],
  A7: ["A2", "E4", "G4", "C#5"],
  Gmaj7: ["G2", "D4", "F#4", "B4"],
  "F#m7": ["F#2", "E4", "A4", "C#5"],
  Em7: ["E3", "D4", "G4", "B4"],
  Gm6: ["G2", "D4", "E4", "Bb4"],
  "D/A": ["A2", "D4", "F#4", "A4"],
};
const ORBIT_FORM = "D E/D D E/D D E/D Bm E7 A7 A7 Gmaj7 F#m7 Em7 A7 Bm Gm6 D/A A7 D E/D D E/D Bm E7 A7 D".split(" ");
const ORBIT_A = "F#5:2 E5:.5 D5:.5 | G#5:1.5 F#5:.5 E5:1 | A5:2 F#5:1 | E5:2 r:.5 A4:.5 | B4:1 D5:1 F#5:1 | G#5:1.5 F#5:.5 E5:.5 D5:.5";
const ORBIT_TUNE = [
  "r:3 | r:2 A4:1",
  ORBIT_A,
  "C#5:1 E5:1 G5:1 | A5:2 G5:.5 E5:.5",
  "B5:2 A5:.5 F#5:.5 | A5:1.5 E5:.5 C#5:1 | D5:1 E5:1 G5:1 | F#5:2 E5:1 | D5:1.5 C#5:.5 B4:1 | Bb4:1 D5:1 E5:1 | F#5:1.5 E5:.5 D5:1 | E5:1 C#5:1 A4:1",
  ORBIT_A,
  "E5:1 G5:1 C#5:1 | D5:3",
].join(" | ");
const ORBIT_BARS = ORBIT_FORM.length + 1;
const ORBIT_PEDAL = "D2:2 D2:2 D2:2 B1:1 E2:1 A1:2 G1:1 F#1:1 E2:1 A1:1 B1:1 G1:1 A1:2 D2:2 D2:2 B1:1 E2:1 A1:1 D2:2".split(" ").map((p) => p.split(":"));
const FLOOR: Patch = {
  layers: [
    { type: "sine", ratio: 1, level: 0.85 },
    { type: "sine", ratio: 2, level: 0.6 },
    { type: "sawtooth", ratio: 1, level: 0.7 },
  ],
  cutoff: 380,
  open: 0,
  q: 0.8,
  close: 0.5,
  attack: 0.55,
  release: 0.7,
};
const ORBIT_ROLL = ["D3", "A3", "D4", "F#4", "A4", "C#5", "E5", "G#5"];

const ORBIT_LEVEL = 0.85;

export const lowOrbitNotes = (): Note[] => {
  const melody = line(ORBIT_TUNE, 3);
  const echo = melody.filter((h) => h.beat >= 30 && h.beat < 54).map((h) => ({ ...h, beat: h.beat + 1.5, pitch: h.pitch + 12 }));
  const bass: Hit[] = [];
  const plinks: Hit[] = [];
  ORBIT_FORM.forEach((name, bar) => {
    const [root, a, b, c] = ORBIT_CHORDS[name];
    const at = bar * 3;
    bass.push(...hits([root], at, 3));
    plinks.push(...hits([a, b], at + 1, 1), ...hits([b, c], at + 2, 1));
    if (bar >= 10 && bar < 18) plinks.push(...hits([c], at + 2.5, 0.5));
  });
  const end = ORBIT_FORM.length * 3;
  const roll = ORBIT_ROLL.map((p, i) => ({ beat: end + i / 3, len: 3, pitch: midi(p) }));
  const time = clock((b) => (b < end - 6 ? 88 : 88 - 26 * Math.min(1, (b - (end - 6)) / 6)), ORBIT_BARS * 3);
  const floor: Note[] = [];
  let bar = 0;
  for (const [name, bars] of ORBIT_PEDAL) {
    const t = time(bar * 3);
    const stop = time((bar + Number(bars)) * 3) + (bar + Number(bars) > ORBIT_FORM.length ? 2.5 : -0.35);
    floor.push(bassNote(FLOOR, [{ t, freq: hz(midi(name)), dur: stop - t }], 0.02 * ORBIT_LEVEL));
    bar += Number(bars);
  }
  return [...perform(
    [
      { hits: melody, voice: tine, gain: 0.042 },
      { hits: echo, voice: tine, gain: 0.015 },
      { hits: plinks, voice: tine, gain: 0.018 },
      { hits: bass, voice: comb, gain: 0.045 },
      { hits: roll, voice: tine, gain: 0.024 },
    ],
    time,
    wobble(9, 0.42),
    ORBIT_LEVEL,
  ), ...floor].sort((a, b) => a.t - b.t);
};
export const lowOrbit = noteTrack(lowOrbitNotes);

type Quality = "6" | "7" | "o7";
const SHAPES: Record<Quality, readonly number[]> = { "6": [0, 4, 7, 9], "7": [0, 4, 7, 10], o7: [0, 3, 6, 9] };
const chord = (name: string) => {
  const m = /^([A-G][b#]?)(6|7|o7)$/.exec(name);
  if (!m) throw new Error(`Bad chord ${name}`);
  return { root: midi(`${m[1]}2`) % 12, shape: SHAPES[m[2] as Quality] };
};

const HOP_A = "Bb6 G7 C7 F7 Bb6 Bb7 Eb6,Eo7 F7";
const HOP_FORM = ["Bb6 Bb6", HOP_A, HOP_A.replace(/F7$/, "Bb6"), "D7 D7 G7 G7 C7 C7 F7 F7", HOP_A, "Eb6,Eo7 Bb6"]
  .join(" ")
  .split(" ")
  .map((bar) => bar.split(",").map(chord));
const HOP_HEAD =
  "Bb4:.5 D5:1 r:.5 C#5:.5 D5:.5 F5:1 | G5:1 F5:.5 D5:.5 B4:1 r:1 | C5:.5 D5:.5 E5:.5 G5:.5 Bb5:1 A5:.5 G5:.5 | A5:1 F5:.5 Eb5:.5 C5:1 r:.5 A4:.5 | Bb4:.5 D5:.5 F5:.5 Bb5:1 A5:.5 Ab5:.5 G5:.5 | Ab5:1 F5:.5 D5:.5 Bb4:1 r:1 | Eb5:.5 G5:.5 Bb5:1 Db5:.5 E5:.5 G5:1";
const HOP_TUNE = [
  "r:4 | r:2 F4:.5 F#4:.5 G4:.5 A4:.5",
  HOP_HEAD,
  "F5:1 D5:.5 C5:.5 Bb4:1 A4:.5 C5:.5",
  HOP_HEAD,
  "D5:.5 C5:.5 Bb4:1 r:1 D5:.5 E5:.5",
].join(" | ");
const HOP_BRIDGE =
  "F#5:1.5 E5:.5 D5:.5 C5:.5 A4:1 | C5:.5 C#5:.5 D5:.5 F#5:.5 A5:1 r:1 | B5:1.5 A5:.5 G5:.5 F5:.5 D5:1 | F5:.5 F#5:.5 G5:.5 B5:.5 D6:1 r:1 | E6:1.5 D6:.5 C6:.5 Bb5:.5 G5:1 | Bb5:.5 A5:.5 G5:.5 E5:.5 C5:1 r:1 | A5:1 C6:.5 A5:.5 F5:.5 Eb5:.5 C5:1 | Eb5:.5 D5:.5 Db5:.5 C5:.5 A4:1 G4:.5 A4:.5";
const HOP_LAST = [HOP_HEAD, "F5:1 D5:.5 C5:.5 Bb4:1 r:1 | Eb5:.5 E5:.5 F5:.5 G5:.5 A5:.5 Bb5:.5 r:1 | D6:.5 Bb5:1.5 r:2"].join(" | ");

const reed: Voice = (f, s) => [{ t: 0, type: "sine", freq: f, dur: Math.min(s * 0.7, 0.24) + 0.04, gain: 1, attack: 0.015, release: 0.05, fm: [2, 1.6, 0.15] }];
const singer: Voice = (f, s) => [{ t: 0, type: "sine", freq: f, dur: Math.max(0.12, s * 0.85), gain: 0.9, attack: 0.02, release: 0.06, fm: [2, 1.3, 0.25], vibrato: [5.4, 16] }];
const upright: Voice = (f, s) => [{ t: 0, type: "sine", freq: f, dur: s + 0.3, gain: 1, attack: 0.006, fm: [1, 1.4, 0.07] }];
const chop: Voice = (f) => [{ t: 0, type: "sine", freq: f, dur: 0.2, gain: 1, attack: 0.012, release: 0.06, fm: [2, 0.8, 0.08] }];
const block: Voice = (f) => [{ t: 0, type: "sine", freq: f, to: f * 0.88, dur: 0.06, gain: 1, attack: 0.001, fm: [1.53, 2.2, 0.012] }];

const near = (pc: number) => {
  const m = 36 + pc;
  return m < 40 ? m + 12 : m;
};

export const cometHopNotes = (): Note[] => {
  const bars = HOP_FORM.length;
  const bridgeAt = 18 * 4;
  const lead = [...line(HOP_TUNE, 4), ...line(HOP_LAST, 4, 26 * 4)];
  const bridge = line(HOP_BRIDGE, 4, bridgeAt);
  const bass: Hit[] = [];
  const chops: Hit[] = [];
  const wood: Hit[] = [];
  HOP_FORM.forEach((pair, bar) => {
    const at = bar * 4;
    const [a, b = a] = pair;
    const next = HOP_FORM[bar + 1]?.[0];
    if (!next) {
      bass.push({ beat: at, len: 3, pitch: near(a.root) });
      chops.push(...a.shape.slice(1).map((s) => ({ beat: at, len: 2, pitch: 60 + ((a.root + s) % 12) })));
      wood.push({ beat: at, len: 1, pitch: midi("F#5") }, { beat: at + 0.5, len: 1, pitch: midi("C#6") });
      return;
    }
    const r = near(a.root);
    const approach = near(next.root) + (bar % 2 ? 1 : -1);
    const walk = a === b ? [r, r + a.shape[1], r + a.shape[2], approach] : [r, r + a.shape[2], near(b.root), approach];
    walk.forEach((pitch, i) => bass.push({ beat: at + i, len: 1, pitch }));
    if (bar >= 2) for (const [beat, c] of [[0, a], [1.5, a], [2.5, b]] as const) chops.push(...c.shape.slice(1).map((s) => ({ beat: at + beat, len: 0.5, pitch: 60 + ((c.root + s) % 12) })));
    for (const [beat, p] of [[0, "F#5"], [1.5, "C#6"], [2.5, "C#6"], [3, "F#5"]] as const) wood.push({ beat: at + beat, len: 0.5, pitch: midi(p) });
  });
  const end = bars * 4;
  const tempo = clock((b) => (b < end - 6 ? 168 : 168 - 40 * Math.min(1, (b - (end - 6)) / 4)), end);
  const time = (b: number) => tempo(swung(b));
  return perform(
    [
      { hits: lead, voice: reed, gain: 0.042 },
      { hits: bridge, voice: singer, gain: 0.024 },
      { hits: bass, voice: upright, gain: 0.06 },
      { hits: chops, voice: chop, gain: 0.011 },
      { hits: wood, voice: block, gain: 0.032 },
    ],
    time,
    wobble(6, 0.5),
    0.84,
  );
};
export const cometHop = noteTrack(cometHopNotes);
