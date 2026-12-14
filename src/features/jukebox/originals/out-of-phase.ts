import { bassCue, type Patch, type Step } from "../bass";
import { cueTrack, type Cue } from "../cues";

const VOLUME = 0.272;
const LEVEL = 0.274;
const PULSE = 0.115;
const PATTERN = [76, 83, 78, 87, 80, 82, 71, 85];
const ACCENT = [1, 0.72, 0.78, 0.95, 0.7, 0.78, 0.92, 0.72];
const N = PATTERN.length;
const DRIFT = 24;
const HOLDS = [3, 3, 4, 4, 4, 3, 3, 3];
const RESULT_STEPS = [0, 3, 6];
const THROB_NOTES = [28, 35, 37, 32, 30, 39, 35, 28];
const THROB_DUCK = [1, 0.55, 0.8, 0.55];
const THROB: Patch = {
  layers: [
    { type: "sine", ratio: 1, level: 1 },
    { type: "sawtooth", ratio: 1, level: 0.8 },
  ],
  cutoff: 160,
  open: 0,
  q: 4,
  close: 0.15,
  attack: 0.035,
  release: 0.035,
};

const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

function bar(m: number, t: number, gain: number, pan: number, ring = 1): Cue {
  const f = hz(m);
  const decay = Math.min(0.7, 0.3 * Math.sqrt(659 / f)) * ring;
  const modes: [number, number, number][] = [
    [1, 1, decay],
    [3.93, 0.55, decay * 0.22],
    [9.4, 0.12, 0.012],
  ];
  const dur = decay * 5;
  return {
    t,
    dur,
    fire(out, at) {
      const ctx = out.context;
      const p = ctx.createStereoPanner();
      p.pan.setValueAtTime(pan, at);
      const body = ctx.createGain();
      body.gain.setValueAtTime(gain * VOLUME * LEVEL, at);
      body.connect(p).connect(out);
      const made: AudioNode[] = [p, body];
      const oscs: OscillatorNode[] = [];
      for (const [ratio, amp, tau] of modes) {
        const o = ctx.createOscillator();
        o.frequency.value = f * ratio;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(amp, at + 0.0015);
        g.gain.setTargetAtTime(0, at + 0.0015, tau);
        o.connect(g).connect(body);
        o.start(at);
        o.stop(at + dur);
        made.push(o, g);
        oscs.push(o);
      }
      oscs[0].onended = () => made.forEach((n) => n.disconnect());
    },
  };
}

export function outOfPhaseCues(): Cue[] {
  const cues: Cue[] = [];
  const left = (j: number, swell: number) => cues.push(bar(PATTERN[j % N], j * PULSE, 0.3 * ACCENT[j % N] * swell, -0.7));
  const right = (b: number, t: number, swell: number) => cues.push(bar(PATTERN[b % N], t, 0.3 * ACCENT[b % N] * swell, 0.7));
  const swellAt = (j: number, total: number) => 0.85 + 0.15 * Math.sin((Math.PI * j) / total);
  const total = 2 * N + 3 * N + HOLDS.reduce((a, h) => a + h * N + DRIFT - 1, 0);
  let j = 0;
  for (; j < 2 * N; j++) left(j, swellAt(j, total));
  let b = 0;
  for (let r = 0; r < 3 * N; r++, j++, b++) {
    left(j, swellAt(j, total));
    right(b, j * PULSE, swellAt(j, total));
  }
  const sections: number[] = [];
  HOLDS.forEach((reps, k) => {
    sections.push(j);
    const offset = k + 1;
    const from = j * PULSE;
    for (let n = 0; n < DRIFT; n++, b++) right(b, from + (n * PULSE * (DRIFT - 1)) / DRIFT, swellAt(j, total));
    for (let n = 0; n < DRIFT - 1; n++, j++) left(j, swellAt(j, total));
    const third = offset >= 3 && offset <= 6;
    for (let r = 0; r < reps * N; r++, j++, b++) {
      const s = swellAt(j, total);
      left(j, s);
      right(b, j * PULSE, s);
      const i = j % N;
      if (third && RESULT_STEPS.includes(i)) {
        const low = Math.min(PATTERN[i], PATTERN[(i + offset) % N]) - 12;
        const fadeIn = offset === 3 ? Math.min(1, (r + 1) / (2 * N)) : 1;
        cues.push(bar(low, j * PULSE, 0.34 * fadeIn, 0, 1.4));
      }
    }
  });
  cues.push(bar(PATTERN[0], j * PULSE, 0.32, -0.7, 2.2));
  cues.push(bar(PATTERN[0], j * PULSE, 0.32, 0.7, 2.2));
  sections.push(j);
  const first = sections[0];
  const span = j - first;
  const level = 0.3 * VOLUME * LEVEL;
  let steps: Step[] = [];
  let k = 0;
  for (let q = first; q < j; q += 2) {
    const n = (q - first) / 2;
    const was = k;
    while (sections[k + 1] <= q) k++;
    if (steps.length && (k !== was || n % 8 === 0)) {
      cues.push(bassCue(THROB, steps, level));
      steps = [];
    }
    steps.push({ t: q * PULSE, freq: hz(THROB_NOTES[k]), dur: PULSE * 1.3, gain: THROB_DUCK[n % 4] * Math.min(1, (n + 1) / 16), cutoff: 160 * (1100 / 160) ** ((q - first) / span) });
  }
  cues.push(bassCue(THROB, steps, level));
  cues.push(bassCue(THROB, [{ t: j * PULSE, freq: hz(THROB_NOTES[THROB_NOTES.length - 1]), dur: 1.6, cutoff: 1100 }], level));
  return cues;
}

export const outOfPhase = cueTrack(outOfPhaseCues);
