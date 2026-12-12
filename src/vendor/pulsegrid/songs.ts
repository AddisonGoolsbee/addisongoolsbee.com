import { midi, type Part, type TimelineEvent } from "./audio";

const BEATS_PER_BAR = 4;

interface PatternEvent {
  beat: number;
  midi?: number;
  beats: number;
  part: Part;
  gain?: number;
  open?: boolean;
}

export interface Pattern {
  bars: number;
  events: PatternEvent[];
  part: Part;
}

export interface Song {
  id: string;
  title: string;
  bpm: number;
  accent: string;
  patterns: Record<string, Pattern>;
  sections: { bars: number; parts: Record<string, string> }[];
}

export interface RenderedEvent extends TimelineEvent {
  beat: number;
  beats: number;
}

export interface Rendered {
  events: RenderedEvent[];
  bars: number;
  secPerBeat: number;
  duration: number;
}

function steps(str: string) {
  return str.split(/\s+/).filter((tok) => tok && tok !== "|");
}

function pat(str: string, { div = 2, part = "lead" as Part, gain = undefined as number | undefined, legato = 0.9 } = {}): Pattern {
  const toks = steps(str);
  const stepBeats = 1 / div;
  if (toks.length % (div * BEATS_PER_BAR) !== 0) {
    throw new Error(`pattern for "${part}" is ${toks.length} steps, not a whole number of bars`);
  }
  const events: PatternEvent[] = [];
  let open: PatternEvent[] = [];
  for (let i = 0; i < toks.length; i++) {
    const tok = toks[i];
    if (tok === ".") {
      open = [];
      continue;
    }
    if (tok === "-") {
      for (const e of open) e.beats += stepBeats;
      continue;
    }
    open = [];
    for (const name of tok.split("+")) {
      const e = { beat: i * stepBeats, midi: midi(name), beats: stepBeats, part, gain };
      events.push(e);
      open.push(e);
    }
  }
  for (const e of events) e.beats *= legato;
  return { bars: toks.length / (div * BEATS_PER_BAR), events, part };
}

function drum(str: string, { div = 4, part = "kick" as Part, gain = 1, accent = 1.3 } = {}): Pattern {
  const toks = steps(str);
  const stepBeats = 1 / div;
  if (toks.length % (div * BEATS_PER_BAR) !== 0) {
    throw new Error(`drum pattern for "${part}" is ${toks.length} steps, not a whole number of bars`);
  }
  const events: PatternEvent[] = [];
  for (let i = 0; i < toks.length; i++) {
    const tok = toks[i];
    if (tok === ".") continue;
    events.push({ beat: i * stepBeats, part, beats: stepBeats, gain: gain * (tok === "X" ? accent : 1), open: tok === "o" });
  }
  return { bars: toks.length / (div * BEATS_PER_BAR), events, part };
}

const NEON: Song = {
  id: "neon-drive",
  title: "Neon Drive",
  bpm: 128,
  accent: "#00e5ff",
  patterns: {
    pad: pat(
      "A3+C4+E4 - - - | F3+A3+C4 - - - | C4+E4+G4 - - - | G3+B3+D4 - - -",
      { div: 1, part: "pad", legato: 1, gain: 0.075 }),
    bass: pat(
      "A2 . A2 . A2 A2 . A2 | F2 . F2 . F2 F2 . F2 | " +
      "C2 . C2 . C2 C2 . C2 | G2 . G2 . G2 G2 . G2",
      { div: 2, part: "bass", gain: 0.28 }),
    arp: pat(
      "A4 C5 E5 A5 E5 C5 E5 C5 A4 C5 E5 A5 E5 C5 E5 C5 | " +
      "A4 C5 F5 A5 F5 C5 F5 C5 A4 C5 F5 A5 F5 C5 F5 C5 | " +
      "G4 C5 E5 G5 E5 C5 E5 C5 G4 C5 E5 G5 E5 C5 E5 C5 | " +
      "G4 B4 D5 G5 D5 B4 D5 B4 G4 B4 D5 G5 D5 B4 D5 B4",
      { div: 4, part: "arp", gain: 0.1 }),
    leadA: pat(
      "E5 .  D5 C5 .  A4 .  C5 | D5 -  C5 A4 .  .  .  .  | " +
      "C5 .  D5 E5 .  G5 .  E5 | D5 -  -  .  B4 .  .  .  | " +
      "E5 .  D5 C5 .  A4 .  C5 | D5 .  E5 F5 .  A5 .  G5 | " +
      "E5 .  G5 .  E5 .  D5 .  | D5 -  -  -  .  .  .  .",
      { div: 2, part: "lead", gain: 0.21 }),
    leadB: pat(
      "A5 .  G5 E5 .  D5 C5 .  | C5 .  A4 C5 .  F5 .  E5 | " +
      "G5 .  E5 G5 .  C6 .  B5 | A5 .  G5 .  D5 .  B4 .  | " +
      "A5 .  G5 E5 .  D5 C5 .  | C5 .  E5 .  F5 .  A5 .  | " +
      "G5 .  E5 D5 .  C5 .  B4 | A5 -  -  -  -  .  .  .",
      { div: 2, part: "lead", gain: 0.21 }),
    kick:  drum("X . . . x . . . X . . . x . . .", { part: "kick", gain: 0.8 }),
    kickB: drum("X . . . x . . x X . . . x . x .", { part: "kick", gain: 0.8 }),
    snare: drum(". . . . X . . . . . . . X . . x", { part: "snare", gain: 0.4 }),
    hat:   drum(". . x . . . x . . . x . . . o .", { part: "hat", gain: 0.15 }),
    hat16: drum("x . x x x . x x x . x x x . x o", { part: "hat", gain: 0.12 }),
    crash: drum("X " + ". ".repeat(31), { div: 1, part: "crash", gain: 0.28 }),
  },
  sections: [
    { bars: 4, parts: { pad: "pad", arp: "arp", hat: "hat", crash: "crash" } },
    { bars: 4, parts: { pad: "pad", arp: "arp", bass: "bass", kick: "kick", hat: "hat" } },
    { bars: 8, parts: { pad: "pad", arp: "arp", bass: "bass", kick: "kick", snare: "snare", hat: "hat16", lead: "leadA", crash: "crash" } },
    { bars: 4, parts: { pad: "pad", arp: "arp", hat: "hat" } },
    { bars: 8, parts: { pad: "pad", arp: "arp", bass: "bass", kick: "kickB", snare: "snare", hat: "hat16", lead: "leadB", crash: "crash" } },
    { bars: 8, parts: { pad: "pad", arp: "arp", bass: "bass", kick: "kickB", snare: "snare", hat: "hat16", lead: "leadA" } },
    { bars: 4, parts: { pad: "pad", arp: "arp", crash: "crash" } },
  ],
};

const CHERRY: Song = {
  id: "cherry-byte",
  title: "Cherry Byte",
  bpm: 100,
  accent: "#ff7ab6",
  patterns: {
    pad: pat(
      "C4+E4+G4 - - - | G3+B3+D4 - - - | A3+C4+E4 - - - | F3+A3+C4 - - -",
      { div: 1, part: "pad", legato: 1, gain: 0.07 }),
    bass: pat(
      "C2 .  .  C2 .  .  G2 .  | G2 .  .  G2 .  .  D3 .  | " +
      "A2 .  .  A2 .  .  E3 .  | F2 .  .  F2 .  .  C3 .",
      { div: 2, part: "bass", gain: 0.26 }),
    arp: pat(
      "C5 E5 G5 E5 C5 E5 G5 E5 C5 E5 G5 E5 C5 E5 G5 E5 | " +
      "B4 D5 G5 D5 B4 D5 G5 D5 B4 D5 G5 D5 B4 D5 G5 D5 | " +
      "C5 E5 A5 E5 C5 E5 A5 E5 C5 E5 A5 E5 C5 E5 A5 E5 | " +
      "C5 F5 A5 F5 C5 F5 A5 F5 C5 F5 A5 F5 C5 F5 A5 F5",
      { div: 4, part: "arp", gain: 0.09 }),
    leadA: pat(
      "G4 .  A4 B4 .  C5 .  .  | D5 .  C5 B4 .  G4 .  .  | " +
      "A4 .  B4 C5 .  E5 .  D5 | C5 -  -  .  A4 .  .  .  | " +
      "E5 .  D5 C5 .  G4 .  C5 | D5 .  E5 D5 .  B4 .  .  | " +
      "C5 .  E5 .  A5 .  G5 .  | F5 -  E5 .  C5 .  .  .",
      { div: 2, part: "lead", gain: 0.2 }),
    leadB: pat(
      "C5 .  D5 E5 .  G5 .  E5 | D5 .  B4 D5 .  G5 .  .  | " +
      "E5 .  A5 .  G5 E5 .  C5 | A4 -  -  .  C5 .  E5 .  | " +
      "G5 .  F5 E5 .  C5 .  E5 | D5 .  G4 B4 .  D5 .  G5 | " +
      "E5 .  C5 E5 .  A5 .  G5 | F5 -  -  -  .  .  .  .",
      { div: 2, part: "lead", gain: 0.2 }),
    kick:  drum("X . . . . . . . X . . . . . . .", { part: "kick", gain: 0.72 }),
    kickB: drum("X . . . . . x . X . . . . . x .", { part: "kick", gain: 0.72 }),
    snare: drum(". . . . X . . . . . . . X . . .", { part: "snare", gain: 0.34 }),
    hat:   drum("x . . . x . . . x . . . x . . o", { part: "hat", gain: 0.13 }),
    hat8:  drum("x . x . x . x . x . x . x . x o", { part: "hat", gain: 0.12 }),
    crash: drum("X " + ". ".repeat(31), { div: 1, part: "crash", gain: 0.24 }),
  },
  sections: [
    { bars: 4, parts: { pad: "pad", arp: "arp", hat: "hat", crash: "crash" } },
    { bars: 8, parts: { pad: "pad", arp: "arp", bass: "bass", kick: "kick", snare: "snare", hat: "hat8", lead: "leadA", crash: "crash" } },
    { bars: 4, parts: { pad: "pad", arp: "arp", bass: "bass", hat: "hat" } },
    { bars: 8, parts: { pad: "pad", arp: "arp", bass: "bass", kick: "kickB", snare: "snare", hat: "hat8", lead: "leadB", crash: "crash" } },
    { bars: 8, parts: { pad: "pad", arp: "arp", bass: "bass", kick: "kickB", snare: "snare", hat: "hat8", lead: "leadA" } },
    { bars: 4, parts: { pad: "pad", arp: "arp", crash: "crash" } },
  ],
};

const MIDNIGHT: Song = {
  id: "midnight-protocol",
  title: "Midnight Protocol",
  bpm: 152,
  accent: "#b388ff",
  patterns: {
    pad: pat(
      "D4+F4+A4 - - - | D4+F4+A4 - - - | Bb3+D4+F4 - - - | C4+E4+G4 - - -",
      { div: 1, part: "pad", legato: 1, gain: 0.07 }),
    bass: pat(
      "D2 .  D3 .  D2 .  D3 .  | D2 .  D3 .  D2 D2 D3 .  | " +
      "Bb2 . Bb3 . Bb2 .  Bb3 . | C3 .  C4 .  C3 C3 C4 .",
      { div: 2, part: "bass", gain: 0.3 }),
    arp: pat(
      "D5 A4 F5 A4 D5 A4 F5 A4 D5 A4 F5 A4 D5 A4 F5 A4 | " +
      "D5 A4 F5 A4 D5 A4 F5 A4 D5 A4 F5 A4 E5 A4 G5 A4 | " +
      "D5 Bb4 F5 Bb4 D5 Bb4 F5 Bb4 D5 Bb4 F5 Bb4 D5 Bb4 F5 Bb4 | " +
      "E5 C5 G5 C5 E5 C5 G5 C5 E5 C5 G5 C5 E5 C5 G5 C5",
      { div: 4, part: "arp", gain: 0.085 }),
    leadA: pat(
      "A4 .  .  .  D5 .  C5 .  A4 .  .  .  F4 .  A4 .  | " +
      "D5 .  .  .  F5 .  E5 D5 C5 .  A4 .  D5 .  .  .  | " +
      "F5 .  .  .  D5 .  F5 .  A5 .  G5 F5 .  .  D5 .  | " +
      "E5 .  .  .  G5 .  E5 .  C5 .  .  .  E5 .  D5 .  | " +
      "A4 .  .  .  D5 .  C5 .  A4 .  .  .  F4 .  A4 .  | " +
      "D5 .  .  .  F5 .  A5 .  G5 F5 E5 .  D5 .  .  .  | " +
      "F5 .  D5 .  Bb4 . D5 .  F5 .  A5 .  G5 .  F5 .  | " +
      "E5 .  .  .  C5 .  E5 .  G5 .  .  .  A5 -  -  -",
      { div: 4, part: "lead", gain: 0.19 }),
    leadB: pat(
      "D6 .  A5 .  F5 .  D5 .  A4 .  D5 .  F5 .  A5 .  | " +
      "D6 .  C6 .  A5 .  F5 .  E5 D5 C5 .  D5 .  .  .  | " +
      "Bb5 . A5 .  F5 .  D5 .  Bb4 . D5 .  F5 .  A5 .  | " +
      "C6 .  B5 .  G5 .  E5 .  C5 .  E5 .  G5 .  B5 .  | " +
      "D6 .  A5 .  F5 .  D5 .  A4 .  D5 .  F5 .  A5 .  | " +
      "D6 .  C6 A5 .  G5 F5 .  E5 .  D5 .  C5 .  A4 .  | " +
      "Bb4 . D5 F5 .  A5 Bb5 . A5 .  G5 .  F5 .  D5 .  | " +
      "C5 .  E5 G5 .  B5 C6 .  D6 -  -  -  -  .  .  .",
      { div: 4, part: "lead", gain: 0.19 }),
    kick:  drum("X . . . x . . . X . . . x . . .", { part: "kick", gain: 0.85 }),
    kickB: drum("X . . x x . . . X . . x x . x .", { part: "kick", gain: 0.85 }),
    snare: drum(". . . . X . . . . . . x X . . .", { part: "snare", gain: 0.42 }),
    hat:   drum(". . x . . . x . . . x . . . x .", { part: "hat", gain: 0.14 }),
    hat16: drum("x . x x x . x x x . x x x o x x", { part: "hat", gain: 0.11 }),
    crash: drum("X " + ". ".repeat(31), { div: 1, part: "crash", gain: 0.3 }),
  },
  sections: [
    { bars: 4, parts: { pad: "pad", bass: "bass", hat: "hat", crash: "crash" } },
    { bars: 4, parts: { pad: "pad", arp: "arp", bass: "bass", kick: "kick", hat: "hat16" } },
    { bars: 8, parts: { pad: "pad", arp: "arp", bass: "bass", kick: "kick", snare: "snare", hat: "hat16", lead: "leadA", crash: "crash" } },
    { bars: 4, parts: { pad: "pad", arp: "arp", bass: "bass", hat: "hat16" } },
    { bars: 8, parts: { pad: "pad", arp: "arp", bass: "bass", kick: "kickB", snare: "snare", hat: "hat16", lead: "leadB", crash: "crash" } },
    { bars: 8, parts: { pad: "pad", arp: "arp", bass: "bass", kick: "kickB", snare: "snare", hat: "hat16", lead: "leadA" } },
    { bars: 4, parts: { pad: "pad", bass: "bass", crash: "crash" } },
  ],
};

const GLASS: Song = {
  id: "glass-rain",
  title: "Glass Rain",
  bpm: 84,
  accent: "#7bffb2",
  patterns: {
    pad: pat(
      "F3+A3+C4 - - - | D3+F3+A3 - - - | Bb3+D4+F4 - - - | C4+E4+G4 - - -",
      { div: 1, part: "pad", legato: 1, gain: 0.09 }),
    bass: pat(
      "F2 .  .  .  .  .  C3 .  | D2 .  .  .  .  .  A2 .  | " +
      "Bb2 . .  .  .  .  F3 .  | C3 .  .  .  .  .  G3 .",
      { div: 2, part: "bass", gain: 0.24 }),
    arp: pat(
      "F4 .  A4 .  C5 .  A4 .  | D4 .  F4 .  A4 .  F4 .  | " +
      "Bb4 . D5 .  F5 .  D5 .  | C5 .  E5 .  G5 .  E5 .",
      { div: 2, part: "arp", gain: 0.1 }),
    arpB: pat(
      "F4 A4 C5 F5 C5 A4 C5 A4 | D4 F4 A4 D5 A4 F4 A4 F4 | " +
      "Bb4 D5 F5 Bb5 F5 D5 F5 D5 | C5 E5 G5 C6 G5 E5 G5 E5",
      { div: 2, part: "arp", gain: 0.09 }),
    leadA: pat(
      "C5 .  .  .  A4 .  F4 .  | D5 .  .  .  A4 .  .  .  | " +
      "F5 .  .  D5 .  .  Bb4 . | C5 -  -  .  .  .  .  .  | " +
      "C5 .  .  .  A4 .  C5 .  | D5 .  F5 .  E5 .  D5 .  | " +
      "F5 .  .  E5 .  D5 .  C5 | A4 -  -  -  .  .  .  .",
      { div: 2, part: "lead", gain: 0.2 }),
    leadB: pat(
      "A5 .  G5 .  F5 .  C5 .  | D5 .  F5 .  A5 .  .  .  | " +
      "Bb5 . A5 .  F5 .  D5 .  | C5 .  E5 .  G5 .  .  .  | " +
      "A5 .  G5 F5 .  E5 .  C5 | D5 .  .  F5 .  A5 .  G5 | " +
      "F5 .  D5 .  C5 .  A4 .  | F4 -  -  -  -  .  .  .",
      { div: 2, part: "lead", gain: 0.2 }),
    kick:  drum("X . . . . . . . x . . . . . . .", { part: "kick", gain: 0.62 }),
    snare: drum(". . . . . . . . X . . . . . . .", { part: "snare", gain: 0.26 }),
    hat:   drum(". . . . x . . . . . . . x . . o", { part: "hat", gain: 0.1 }),
    crash: drum("X " + ". ".repeat(31), { div: 1, part: "crash", gain: 0.2 }),
  },
  sections: [
    { bars: 4, parts: { pad: "pad", arp: "arp", crash: "crash" } },
    { bars: 8, parts: { pad: "pad", arp: "arp", bass: "bass", kick: "kick", hat: "hat", lead: "leadA" } },
    { bars: 4, parts: { pad: "pad", arp: "arpB", bass: "bass", hat: "hat" } },
    { bars: 8, parts: { pad: "pad", arp: "arpB", bass: "bass", kick: "kick", snare: "snare", hat: "hat", lead: "leadB", crash: "crash" } },
    { bars: 8, parts: { pad: "pad", arp: "arpB", bass: "bass", kick: "kick", snare: "snare", hat: "hat", lead: "leadA" } },
    { bars: 4, parts: { pad: "pad", arp: "arp", crash: "crash" } },
  ],
};

export const SONGS = [CHERRY, NEON, GLASS, MIDNIGHT];

export function renderSong(song: Song): Rendered {
  const secPerBeat = 60 / song.bpm;
  const events: RenderedEvent[] = [];
  let bar = 0;
  for (const section of song.sections) {
    for (const patName of Object.values(section.parts)) {
      const pattern = song.patterns[patName];
      if (!pattern) throw new Error(`${song.id}: unknown pattern "${patName}"`);
      for (let b = 0; b < section.bars; b += pattern.bars) {
        const offset = (bar + b) * BEATS_PER_BAR;
        const limit = (bar + section.bars) * BEATS_PER_BAR;
        for (const e of pattern.events) {
          const beat = offset + e.beat;
          if (beat >= limit - 1e-6) continue;
          events.push({
            t: beat * secPerBeat,
            beat,
            part: e.part,
            midi: e.midi,
            dur: e.beats * secPerBeat,
            beats: e.beats,
            gain: e.gain,
            open: e.open,
          });
        }
      }
    }
    bar += section.bars;
  }
  events.sort((a, b) => a.t - b.t || a.part.localeCompare(b.part));
  return { events, bars: bar, secPerBeat, duration: bar * BEATS_PER_BAR * secPerBeat };
}
