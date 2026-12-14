import { bassCue, type Patch } from "../bass";
import { cueTrack, type Cue } from "../cues";

const VOLUME = 0.272;
const LEVEL = 0.381;
const ROOT = 287;
const CENTS = [0, 145, 310, 680, 815];

const DRONE: Patch = {
  layers: [
    { type: "sine", ratio: 1, level: 0.7 },
    { type: "sine", ratio: 1, level: 0.7, hz: 0.9 },
    { type: "sine", ratio: 2, level: 0.45 },
    { type: "sine", ratio: 4, level: 0.5 },
    { type: "sine", ratio: 8, level: 0.16 },
  ],
  cutoff: 2000,
  open: 0,
  q: 0.5,
  close: 0.1,
  attack: 0.9,
  release: 0.5,
  sustain: [0.35, 4],
};

const pitch = (d: number, octave = 0) => ROOT * 2 ** ((CENTS[((d % 5) + 5) % 5] + 1200 * (Math.floor(d / 5) + octave)) / 1200);

interface Mode {
  ratio: number;
  amp: number;
  decay: number;
}

interface Metal {
  modes: readonly Mode[];
  beat: number;
  attack: number;
  dip: number;
  pan: number;
}

const GONG: Metal = {
  modes: [
    { ratio: 1, amp: 1, decay: 2.2 },
    { ratio: 2.03, amp: 0.55, decay: 1.6 },
    { ratio: 2.98, amp: 0.3, decay: 0.9 },
    { ratio: 4.27, amp: 0.16, decay: 0.45 },
    { ratio: 5.61, amp: 0.08, decay: 0.2 },
  ],
  beat: 1.7,
  attack: 0.018,
  dip: 0.025,
  pan: 0,
};

const KEMPUL: Metal = {
  modes: [
    { ratio: 1, amp: 1, decay: 1.3 },
    { ratio: 2.06, amp: 0.4, decay: 0.7 },
    { ratio: 3.12, amp: 0.22, decay: 0.35 },
    { ratio: 4.6, amp: 0.1, decay: 0.15 },
  ],
  beat: 2.6,
  attack: 0.01,
  dip: 0.015,
  pan: 0.1,
};

const KETUK: Metal = {
  modes: [
    { ratio: 1, amp: 1, decay: 0.09 },
    { ratio: 1.58, amp: 0.5, decay: 0.05 },
    { ratio: 2.43, amp: 0.3, decay: 0.03 },
  ],
  beat: 4,
  attack: 0.004,
  dip: 0.04,
  pan: -0.15,
};

const SLENTHEM: Metal = {
  modes: [
    { ratio: 1, amp: 1, decay: 0.75 },
    { ratio: 2.71, amp: 0.32, decay: 0.3 },
    { ratio: 5.18, amp: 0.12, decay: 0.12 },
    { ratio: 9.07, amp: 0.2, decay: 0.012 },
  ],
  beat: 3.8,
  attack: 0.003,
  dip: 0,
  pan: 0,
};

const bell = (pan: number): Metal => ({
  modes: [
    { ratio: 1, amp: 1, decay: 0.32 },
    { ratio: 2.76, amp: 0.42, decay: 0.14 },
    { ratio: 5.4, amp: 0.18, decay: 0.06 },
    { ratio: 8.93, amp: 0.08, decay: 0.03 },
    { ratio: 12.7, amp: 0.25, decay: 0.006 },
  ],
  beat: 6,
  attack: 0.002,
  dip: 0,
  pan,
});

const POLOS = bell(-0.4);
const SANGSIH = bell(0.4);

function strike(m: Metal, f: number, t: number, gain: number, damp = Infinity): Cue {
  const ring = Math.min(damp + 0.2, Math.max(...m.modes.map((p) => p.decay)) * 5);
  return {
    t,
    dur: ring,
    fire(out, at) {
      const ctx = out.context;
      const end = at + ring;
      const pan = ctx.createStereoPanner();
      pan.pan.setValueAtTime(m.pan, at);
      const body = ctx.createGain();
      body.gain.setValueAtTime(gain * VOLUME * LEVEL, at);
      if (damp < Infinity) body.gain.setTargetAtTime(0, at + damp, 0.035);
      body.connect(pan).connect(out);
      const made: AudioNode[] = [pan, body];
      const oscs: OscillatorNode[] = [];
      for (const p of m.modes) {
        if (f * p.ratio > 16000) continue;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(p.amp / 2, at + m.attack);
        g.gain.setTargetAtTime(0, at + m.attack, p.decay);
        g.connect(body);
        made.push(g);
        for (const shift of [0, m.beat * Math.sqrt(p.ratio)]) {
          const o = ctx.createOscillator();
          const hz = f * p.ratio + shift;
          o.frequency.value = hz * (1 + m.dip);
          if (m.dip) {
            o.frequency.setValueAtTime(hz * (1 + m.dip), at);
            o.frequency.exponentialRampToValueAtTime(hz, at + 0.35);
          }
          o.connect(g);
          o.start(at);
          o.stop(end);
          oscs.push(o);
          made.push(o);
        }
      }
      oscs[0].onended = () => made.forEach((n) => n.disconnect());
    },
  };
}

const BUKA = [3, 4, 3, 2, 1, 2, 4, 3, 1, 2];
const CYCLES = [
  [0, 2, 1, 2, 4, 3, 2, 1, 2, 3, 5, 4, 3, 4, 2, 3, 1, 2, 4, 1],
  [0, 2, 1, 2, 4, 3, 4, 5, 6, 5, 4, 3, 4, 2, 1, 2, 3, 1, 2, 1],
  [0, 2, 1, 2, 4, 3, 2, 1, 2, 3, 5, 4, 3, 4, 2, 3, 1, 2, 4, 1],
  [0, 2, 1, 2, 4, 3, 2, 1, 2, 3, 2, 1, 3, 2, 4, 3, 2, 4, 2, 1],
];
const CORE = [...BUKA, ...CYCLES.flat()];
const FIGURES = [
  [0, 1, 2, 1],
  [2, 1, 0, 1],
  [1, 0, 1, 2],
  [0, 2, 1, 2],
  [1, 2, 0, 1],
];
const TEMPO: [number, number][] = [
  [0, 62],
  [10, 70],
  [30, 92],
  [50, 108],
  [62, 114],
  [70, 112],
  [90, 54],
];

const bpm = (beat: number) => {
  const k = TEMPO.findIndex(([b]) => b > beat);
  if (k < 0) return TEMPO[TEMPO.length - 1][1];
  const [b0, v0] = TEMPO[k - 1];
  const [b1, v1] = TEMPO[k];
  return v0 + ((v1 - v0) * (beat - b0)) / (b1 - b0);
};

export function fiveMoonsCues(): Cue[] {
  const steps = CORE.length * 4 + 1;
  const at = [0];
  for (let i = 0; i < steps; i++) at.push(at[i] + 60 / bpm(i / 4) / 4);
  const cues: Cue[] = [];
  const gongs: number[] = [];
  CORE.forEach((d, k) => {
    const t = at[k * 4];
    const beat = at[k * 4 + 4] - t;
    const bar = Math.floor(k / 5);
    const inBar = k % 5;
    const cycle = k - BUKA.length;
    cues.push(strike(SLENTHEM, pitch(d, -1), t, k < BUKA.length ? 0.5 : 0.42, beat * 1.15));
    if (cycle < 0) return;
    if (cycle % 20 === 0) {
      cues.push(strike(GONG, pitch(0, -2), t, 0.62));
      gongs.push(t);
    }
    else if (inBar === 0) cues.push(strike(KEMPUL, pitch(d, -2), t, 0.42));
    if (inBar === 3) cues.push(strike(KETUK, pitch(1, 0), t, 0.3, 0.12));
    const last = cycle >= 70;
    const telu = cycle >= 20;
    const fig = FIGURES[(inBar + bar * 2) % 5];
    for (let s = 0; s < 4; s++) {
      if (last && s % 2) continue;
      const ts = at[k * 4 + s];
      const gap = at[k * 4 + s + 1] - ts;
      const off = fig[s];
      const f = pitch(d + off, 1);
      const accent = s === 0 ? 1 : 0.8;
      const polos = telu ? off <= 1 : s % 2 === 0;
      const sangsih = telu ? off >= 1 : s % 2 === 1;
      if (polos) cues.push(strike(POLOS, f, ts, 0.26 * accent, gap * 1.8));
      if (sangsih) cues.push(strike(SANGSIH, f, ts, 0.26 * accent, gap * 1.8));
    }
  });
  const t = at[CORE.length * 4];
  gongs.push(t);
  const drone = 0.3 * VOLUME * LEVEL;
  gongs.forEach((g, i) => cues.push(bassCue(DRONE, [{ t: g, freq: pitch(0, -3), dur: (gongs[i + 1] ?? g + 7) - g - (i < gongs.length - 1 ? 0.6 : 0) }], drone)));
  cues.push(strike(GONG, pitch(0, -2), t, 0.7));
  cues.push(strike(SLENTHEM, pitch(0, -1), t, 0.45));
  cues.push(strike(POLOS, pitch(0, 1), t, 0.24));
  cues.push(strike(SANGSIH, pitch(5, 1), t, 0.2));
  return cues;
}

export const fiveMoons = cueTrack(fiveMoonsCues);
