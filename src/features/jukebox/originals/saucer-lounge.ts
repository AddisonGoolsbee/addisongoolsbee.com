import { cueTrack, type Cue } from "../cues";

const VOLUME = 0.272;
const LEVEL = 0.481;
const BARS = 17;
const FERMATA = 6;

const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

const CHORDS: Record<string, [number, number[]]> = {
  Ebmaj9: [39, [55, 58, 62, 65]],
  Cm9: [36, [51, 55, 58, 62]],
  Fm9: [41, [56, 60, 63, 67]],
  Bb13: [34, [56, 60, 62, 67]],
  Gm9: [43, [53, 57, 58, 62]],
  C7b9: [36, [52, 57, 58, 61]],
  D13: [38, [54, 59, 60, 64]],
  Gmaj9: [43, [54, 57, 59, 62]],
  Em9: [40, [55, 59, 62, 66]],
  Am9: [45, [55, 59, 60, 64]],
  Bm9: [35, [57, 61, 62, 66]],
  E13: [40, [56, 61, 62, 66]],
  Abmaj9: [44, [55, 58, 60, 63]],
  Abm6: [44, [53, 56, 59, 63]],
};

const CHART = [
  ["Ebmaj9", "Cm9"],
  ["Ebmaj9", "Cm9"],
  ["Fm9", "Bb13"],
  ["Gm9", "C7b9"],
  ["Fm9", "Bb13"],
  ["Ebmaj9", "Cm9"],
  ["Fm9", "Bb13"],
  ["Gm9", "C7b9"],
  ["Fm9", "D13"],
  ["Gmaj9", "Em9"],
  ["Am9", "D13"],
  ["Bm9", "E13"],
  ["Am9", "Bb13"],
  ["Ebmaj9", "Cm9"],
  ["Fm9", "Bb13"],
  ["Abmaj9", "Abm6"],
  ["Ebmaj9"],
];

const PHRASES: [number, [number, number][]][] = [
  [9, [[70, 3], [79, 6], [77, 3], [75, 3], [80, 6], [79, 3], [74, 3], [82, 6], [81, 3], [79, 3], [77, 6]]],
  [57, [[72, 3], [75, 3], [79, 3], [82, 6], [84, 6], [82, 3], [80, 3], [79, 6], [77, 3], [76, 3], [77, 6], [78, 5]]],
  [108, [[79, 9], [83, 3], [84, 6], [81, 3], [78, 3], [86, 6], [83, 3], [80, 3], [81, 6], [82, 5]]],
  [156, [[79, 3], [82, 3], [87, 6], [84, 6], [80, 3], [77, 3], [79, 6], [77, 6], [75, 12 + FERMATA]]],
];

const tempo = (bar: number) => (bar < 15 ? 63 : Math.max(48, 63 - (bar - 15) * 7));

const clock = () => {
  const at = [0];
  for (let e = 0; e < BARS * 12 + FERMATA; e++) at.push(at[e] + 20 / tempo(e / 12));
  return at;
};

let noise: AudioBuffer | null = null;
function noiseOf(ctx: BaseAudioContext) {
  if (noise?.sampleRate === ctx.sampleRate) return noise;
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return noise;
}

const release = (made: AudioNode[], src: AudioScheduledSourceNode) => (src.onended = () => made.forEach((n) => n.disconnect()));

function theremin(notes: { t: number; f: number; len: number }[], gain: number, fade: number): Cue {
  const t0 = notes[0].t;
  const last = notes[notes.length - 1];
  const tail = last.t + last.len - t0;
  const dur = tail + fade * 5;
  return {
    t: t0,
    dur,
    fire(out, at) {
      const ctx = out.context;
      const end = at + dur;
      const amp = ctx.createGain();
      amp.gain.value = 0;
      const peak = gain * VOLUME * LEVEL;
      amp.gain.setValueAtTime(0, at);
      amp.gain.setTargetAtTime(peak * 0.8, at, 0.09);
      const tone = ctx.createOscillator();
      const over = ctx.createOscillator();
      const overGain = ctx.createGain();
      overGain.gain.setValueAtTime(0.07, at);
      const lfo = ctx.createOscillator();
      lfo.frequency.setValueAtTime(5.4, at);
      const vib = ctx.createGain();
      const vib2 = ctx.createGain();
      vib.gain.setValueAtTime(0, at);
      vib2.gain.setValueAtTime(0, at);
      lfo.connect(vib).connect(tone.frequency);
      lfo.connect(vib2).connect(over.frequency);
      tone.connect(amp);
      over.connect(overGain).connect(amp);
      amp.connect(out);
      notes.forEach((n, i) => {
        const s = at + n.t - t0;
        if (i === 0) {
          tone.frequency.setValueAtTime(n.f, at);
          over.frequency.setValueAtTime(n.f * 2, at);
        } else {
          const leap = Math.abs(Math.log2(n.f / notes[i - 1].f)) * 12;
          const glide = Math.min(0.3, 0.1 + leap * 0.025);
          tone.frequency.setTargetAtTime(n.f, s - glide * 0.6, glide / 3);
          over.frequency.setTargetAtTime(n.f * 2, s - glide * 0.6, glide / 3);
          amp.gain.setTargetAtTime(peak * 0.72, s - glide * 0.6, 0.06);
          vib.gain.setTargetAtTime(0, s - glide * 0.6, 0.04);
          vib2.gain.setTargetAtTime(0, s - glide * 0.6, 0.04);
        }
        const swell = Math.min(1.1, 0.85 + n.len * 0.06);
        amp.gain.setTargetAtTime(peak * swell, s + 0.08, Math.max(0.15, n.len * 0.3));
        const wait = Math.min(0.4, n.len * 0.35);
        vib.gain.setTargetAtTime(n.f * 0.008, s + wait, 0.22);
        vib2.gain.setTargetAtTime(n.f * 0.016, s + wait, 0.22);
      });
      amp.gain.setTargetAtTime(0, at + tail - fade * 0.4, fade);
      for (const o of [tone, over, lfo]) {
        o.start(at);
        o.stop(end);
      }
      release([tone, over, lfo, overGain, vib, vib2, amp], tone);
    },
  };
}

function organ(notes: number[], t: number, len: number, gain: number, fade: number): Cue {
  const dur = len + fade * 5;
  return {
    t,
    dur,
    fire(out, at) {
      const ctx = out.context;
      const end = at + dur;
      const body = ctx.createGain();
      body.gain.value = 0;
      const level = gain * VOLUME * LEVEL;
      body.gain.setValueAtTime(0, at);
      body.gain.setTargetAtTime(level, at, 0.07);
      body.gain.setTargetAtTime(0, at + len, fade);
      const trem = ctx.createGain();
      trem.gain.setValueAtTime(0.78, at);
      const lfo = ctx.createOscillator();
      lfo.frequency.setValueAtTime(3.3, at);
      const depth = ctx.createGain();
      depth.gain.setValueAtTime(0.22, at);
      lfo.connect(depth).connect(trem.gain);
      const tone = ctx.createBiquadFilter();
      tone.type = "lowpass";
      tone.frequency.setValueAtTime(1900, at);
      tone.Q.setValueAtTime(0.5, at);
      tone.connect(trem).connect(body).connect(out);
      const made: AudioNode[] = [body, trem, depth, tone, lfo];
      const srcs: OscillatorNode[] = [lfo];
      for (const m of notes)
        for (const [ratio, amp] of [[1, 1], [2, 0.42], [3, 0.18]]) {
          const o = ctx.createOscillator();
          o.frequency.setValueAtTime(hz(m) * ratio, at);
          o.detune.setValueAtTime((m % 3) - 1, at);
          const g = ctx.createGain();
          g.gain.setValueAtTime(amp / notes.length, at);
          o.connect(g).connect(tone);
          made.push(o, g);
          srcs.push(o);
        }
      for (const o of srcs) {
        o.start(at);
        o.stop(end);
      }
      release(made, lfo);
    },
  };
}

function bass(m: number, t: number, len: number, gain: number): Cue {
  const dur = len + 0.4;
  return {
    t,
    dur,
    fire(out, at) {
      const ctx = out.context;
      const end = at + dur;
      const f = hz(m);
      const amp = ctx.createGain();
      amp.gain.value = 0;
      const peak = gain * VOLUME * LEVEL;
      amp.gain.setValueAtTime(0, at);
      amp.gain.linearRampToValueAtTime(peak, at + 0.006);
      amp.gain.setTargetAtTime(peak * 0.45, at + 0.006, 0.07);
      amp.gain.setTargetAtTime(0, at + 0.2, 0.55);
      amp.gain.setTargetAtTime(0, at + len, 0.07);
      const string = ctx.createOscillator();
      string.type = "sawtooth";
      const body = ctx.createOscillator();
      for (const o of [string, body]) {
        o.frequency.setValueAtTime(f * 1.012, at);
        o.frequency.exponentialRampToValueAtTime(f, at + 0.05);
      }
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.Q.setValueAtTime(1.6, at);
      lp.frequency.setValueAtTime(1100, at);
      lp.frequency.setTargetAtTime(230, at + 0.005, 0.08);
      const sawGain = ctx.createGain();
      sawGain.gain.setValueAtTime(0.5, at);
      string.connect(sawGain).connect(lp);
      body.connect(lp);
      lp.connect(amp).connect(out);
      for (const o of [string, body]) {
        o.start(at);
        o.stop(end);
      }
      release([string, body, sawGain, lp, amp], string);
    },
  };
}

function brush(t: number, len: number, gain: number, sweep: boolean): Cue {
  const dur = len + 0.1;
  return {
    t,
    dur,
    fire(out, at) {
      const ctx = out.context;
      const src = ctx.createBufferSource();
      src.buffer = noiseOf(ctx);
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.Q.setValueAtTime(sweep ? 0.7 : 1.2, at);
      bp.frequency.setValueAtTime(sweep ? 2600 : 5200, at);
      if (sweep) bp.frequency.linearRampToValueAtTime(5400, at + len);
      const amp = ctx.createGain();
      amp.gain.value = 0;
      const peak = gain * VOLUME * LEVEL;
      amp.gain.setValueAtTime(0, at);
      if (sweep) {
        amp.gain.linearRampToValueAtTime(peak, at + len * 0.55);
        amp.gain.linearRampToValueAtTime(0, at + len);
      } else {
        amp.gain.linearRampToValueAtTime(peak, at + 0.004);
        amp.gain.setTargetAtTime(0, at + 0.004, len / 4);
      }
      src.connect(bp).connect(amp).connect(out);
      src.start(at, Math.random() * 1.5);
      src.stop(at + dur);
      release([src, bp, amp], src);
    },
  };
}

export function saucerLoungeCues(): Cue[] {
  const at = clock();
  const cues: Cue[] = [];
  CHART.forEach((chords, bar) => {
    const e0 = bar * 12;
    const end = bar === BARS - 1;
    chords.forEach((name, half) => {
      const [root, voicing] = CHORDS[name];
      const e = e0 + half * 6;
      const span = end ? 12 + FERMATA : 6;
      const bright = bar >= 9 && bar < 13 ? 1.1 : 1;
      cues.push(organ(voicing, at[e], at[e + span] - at[e] + 0.05, 0.11 * bright * (bar === 0 ? 0.8 : 1), end ? 1.1 : 0.08));
      const fifth = root + 7 <= 46 ? root + 7 : root - 5;
      cues.push(bass(root, at[e], end ? 2.5 : at[e + 3] - at[e] - 0.05, 0.5));
      if (!end) cues.push(bass(fifth, at[e + 3], at[e + 6] - at[e + 3] - 0.05, 0.32));
    });
    if (bar === 0) return;
    for (let beat = 0; beat < 4; beat++) {
      const e = e0 + beat * 3;
      if (end && beat > 0) break;
      cues.push(brush(at[e], at[e + 3] - at[e], beat % 2 ? 0.05 : 0.065, true));
      if (end) break;
      cues.push(brush(at[e + 1], 0.06, 0.035, false));
      cues.push(brush(at[e + 2], 0.07, 0.05, false));
    }
  });
  for (const [start, notes] of PHRASES) {
    let e = start;
    const timed = notes.map(([m, len]) => {
      const n = { t: at[e], f: hz(m), len: at[e + len] - at[e] };
      e += len;
      return n;
    });
    cues.push(theremin(timed, 0.12, start === 156 ? 0.9 : 0.15));
  }
  return cues;
}

export const saucerLounge = cueTrack(saucerLoungeCues);
