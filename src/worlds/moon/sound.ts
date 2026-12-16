import { quantumStart } from "../../engine/audio/oscillator";
import { createWorldAudio, type Ear, type XYZ } from "../../engine/audio";
import { sfx } from "../../engine/sound";
import { decoded } from "../../engine/sound/decoded";
import { heard } from "../../features/jukebox/songs";

export type Sound = ReturnType<typeof createSound>;
export type Surface = "dust" | "stone" | "metal" | "wood" | "moonlet" | "rung";

export const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
export const LEVEL = 0.22;
export const TUNE = { steps: [0, 2, 4, 5, 6, 7], gap: 0.16, root: 196, db: 6.7 };
const STEP: Record<Surface, number> = { dust: 0, stone: 9.2, metal: 4.8, wood: 6.9, moonlet: 21.7, rung: 25.4 };
const STEPS: Partial<Record<Surface, { url: string; piece: number }>> = {
  dust: { url: "/sounds/sfx/steps-dust.mp3", piece: 0.3 },
  stone: { url: "/sounds/sfx/steps-stone.mp3", piece: 0.11 },
  metal: { url: "/sounds/sfx/steps-metal.mp3", piece: 0.35 },
  wood: { url: "/sounds/sfx/steps-wood.mp3", piece: 0.25 },
};

export function createSound() {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let kicked = -1;
  const audio = createWorldAudio();
  const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

  const ensure = () => {
    const shared = audio.ctx;
    if (!shared || ctx === shared) return;
    ctx = shared;
    master = ctx.createGain();
    master.gain.value = LEVEL;
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    for (const rec of Object.values(STEPS)) void decoded(rec.url);
  };

  const out = (at?: XYZ, db = 0) => {
    ensure();
    const placed = master && audio.place(master, at);
    if (!ctx || !placed || !db) return placed;
    const g = ctx.createGain();
    g.gain.value = 10 ** (db / 20);
    g.connect(placed);
    return g;
  };

  const envelope = (gain: GainNode, at: number, peak: number, attack: number, decay: number) => {
    gain.gain.value = 0;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(peak, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
    gain.gain.linearRampToValueAtTime(0, at + attack + decay + 0.01);
  };

  const burst = (to: AudioNode | null, filter: BiquadFilterType, freq: number, q: number, peak: number, decay: number, sweepTo?: number, delay = 0, pan = 0, attack = 0.004) => {
    if (!ctx || !noise || !to) return;
    const t = ctx.currentTime + 0.005 + delay;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.playbackRate.value = 0.6 + Math.random() * 0.5;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + decay);
    f.Q.value = q;
    const g = ctx.createGain();
    envelope(g, t, peak, attack, decay);
    let chain: AudioNode = src.connect(f).connect(g);
    if (pan) {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      chain = chain.connect(p);
    }
    chain.connect(to);
    src.start(t, Math.random() * 0.5, decay + 0.05);
  };

  const tone = (to: AudioNode | null, type: OscillatorType, from: number, toHz: number, peak: number, decay: number, delay = 0) => {
    if (!ctx || !to) return;
    const t = ctx.currentTime + 0.005 + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = from;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(toHz, t + decay);
    const g = ctx.createGain();
    envelope(g, t, peak, 0.006, decay);
    o.connect(g).connect(to);
    o.start(quantumStart(ctx, t));
    o.stop(t + decay + 0.05);
  };

  const recorded = (surface: Surface, v: number, p: number, pan: number) => {
    const rec = STEPS[surface]!;
    const asked = performance.now();
    void decoded(rec.url).then((b) => {
      const o = out(undefined, STEP[surface]);
      if (!ctx || !o || performance.now() - asked > 250) return;
      const t = ctx.currentTime + 0.005;
      const src = ctx.createBufferSource();
      src.buffer = b;
      src.playbackRate.value = p;
      const g = ctx.createGain();
      g.gain.value = v;
      const pn = ctx.createStereoPanner();
      pn.pan.value = pan;
      src.connect(g).connect(pn).connect(o);
      src.start(t, Math.floor(Math.random() * Math.floor(b.duration / rec.piece + 1e-6)) * rec.piece, rec.piece);
    });
  };

  const step = (surface: Surface, side: number, pace: number) => {
    const k = 0.75 + 0.25 * Math.min(1, pace);
    const v = k * rand(0.8, 1.1);
    const pan = side * 0.12;
    const p = rand(0.94, 1.06) * (side > 0 ? 1 : 0.97);
    if (STEPS[surface]) return recorded(surface, v, p, pan);
    const o = out(undefined, STEP[surface]);
    if (surface === "moonlet") {
      const f = 196 * Math.pow(2, SCALE[Math.floor(Math.random() * 5) + 2] / 12);
      tone(o, "sine", 110 * p, 60 * p, 0.06 * v, 0.06);
      tone(o, "sine", f * 2, f * 2, 0.025 * v, 0.35);
    } else {
      tone(o, "triangle", 330 * p, 300 * p, 0.05 * v, 0.08);
      tone(o, "sine", 990 * p, 985 * p, 0.015 * v, 0.12);
    }
  };

  return {
    unlock() {
      ensure();
    },
    listen: (source: () => Ear) => audio.listen(source),
    suspend() {
      audio.hold("pause", true);
    },
    resume() {
      audio.hold("pause", false);
    },
    hold: (reason: string, on: boolean) => audio.hold(reason, on),
    step,
    jump() {
      burst(out(undefined, 31.5), "lowpass", 500, 0.8, 0.07, 0.55, 1800, 0, 0, 0.04);
    },
    land(speed: number) {
      const k = Math.min(1, speed / 9);
      const o = out(undefined, 14.7);
      burst(o, "lowpass", 800 + 600 * k, 0.7, 0.06 + 0.22 * k, 0.3 + 0.25 * k, undefined, 0, 0, 0.012);
      tone(o, "sine", 130, 70, 0.03 + 0.05 * k, 0.2);
    },
    kick(speed: number, at?: XYZ) {
      ensure();
      if (!ctx || ctx.currentTime - kicked < 0.08) return;
      kicked = ctx.currentTime;
      const k = Math.min(1, speed / 6);
      const o = out(at, 11.6);
      tone(o, "triangle", rand(190, 230), 100, 0.15 + 0.15 * k, 0.26);
      burst(o, "bandpass", rand(1200, 1600), 2, 0.05 + 0.08 * k, 0.16, undefined, 0, 0, 0.012);
    },
    knock(at?: XYZ) {
      const o = out(at, 4.4);
      tone(o, "sine", 520, 380, 0.3, 0.6);
      tone(o, "sine", 780, 600, 0.15, 0.5, 0.02);
    },
    plant(at?: XYZ) {
      const o = out(at, 14.2);
      tone(o, "triangle", 160, 60, 0.4, 0.25);
      burst(o, "lowpass", 900, 0.8, 0.2, 0.3);
      tone(o, "sine", 660, 880, 0.08, 0.25, 0.12);
    },
    chime(at: XYZ, k: number) {
      const o = out(at);
      const f = 196 * Math.pow(2, SCALE[Math.min(SCALE.length - 1, 2 + Math.floor(k * 6))] / 12) * 2;
      tone(o, "sine", f, f, 0.05 * k, 0.9);
      tone(o, "sine", f * 1.5, f * 1.5, 0.015 * k, 0.6, 0.05);
    },
    bounce(at?: XYZ) {
      const o = out(at);
      tone(o, "triangle", 1250, 1180, 0.16, 0.18);
      tone(o, "sine", 2480, 2400, 0.06, 0.12, 0.01);
      tone(o, "triangle", 900, 860, 0.08, 0.12, 0.16);
    },
    wheel(at?: XYZ) {
      const o = out(at, 26.2);
      for (let i = 0; i < 6; i++) tone(o, "square", 1300 + i * 90, 900, 0.025, 0.05, i * 0.2);
    },
    refuse() {
      sfx("locked.rattle");
    },
    latch(at?: XYZ) {
      const o = out(at, 14.1);
      tone(o, "square", 240, 120, 0.12, 0.12);
      tone(o, "triangle", 1800, 1500, 0.08, 0.25, 0.03);
    },
    creak(at?: XYZ) {
      tone(out(at, 21.7), "sawtooth", 90, 140, 0.05, 1.1);
    },
    clang(strength: number, at?: XYZ) {
      const k = Math.min(1, strength / 4);
      const o = out(at, 7.3);
      [1, 2.76, 5.4].forEach((m, i) => tone(o, "triangle", 180 * m, 175 * m, (0.3 * k) / (i + 1), 0.7 - i * 0.15));
      tone(o, "sine", 70, 40, 0.4 * k, 0.5);
    },
    jug(index: number, at?: XYZ) {
      const f = 196 * Math.pow(2, SCALE[index % SCALE.length] / 12);
      const o = out(at, 4.7);
      tone(o, "sine", f * 1.25, f, 0.35, 0.5);
      tone(o, "sine", f * 2.01, f * 2, 0.08, 0.35);
      burst(o, "bandpass", f * 3, 6, 0.05, 0.15);
    },
    tune() {
      const o = out(undefined, TUNE.db);
      TUNE.steps.forEach((n, i) => {
        const f = TUNE.root * Math.pow(2, SCALE[n] / 12);
        tone(o, "sine", f * 1.25, f, 0.3, 0.6, i * TUNE.gap);
      });
      if (o) heard("henge");
    },
    found() {
      const o = out(undefined, 9.5);
      [660, 880, 1320].forEach((f, i) => tone(o, "sine", f, f * 0.99, 0.12, 0.35, i * 0.09));
    },
    tick() {
      tone(out(undefined, 17.4), "square", 1250, 1150, 0.04, 0.06);
    },
    cancel() {
      tone(out(undefined, 18.5), "triangle", 520, 260, 0.12, 0.22);
    },
    fizzle() {
      const o = out();
      for (const d of [0, 0.17]) {
        tone(o, "square", 104, 98, 0.44, 0.12, d);
        tone(o, "square", 147, 139, 0.29, 0.12, d);
      }
      tone(o, "sawtooth", 180, 40, 0.37, 0.55, 0.36);
      for (let i = 0; i < 4; i++) burst(o, "bandpass", rand(1800, 3200), 4, 0.37, 0.015, undefined, 0.38 + i * rand(0.05, 0.09));
    },
    boing(at?: XYZ) {
      const o = out(at, 6.9);
      tone(o, "sine", 160, 640, 0.35, 0.5);
      tone(o, "triangle", 320, 1280, 0.12, 0.45, 0.03);
    },
    whoosh(duration: number) {
      burst(out(undefined, 29.6), "bandpass", 300, 1.5, 0.25, duration, 90);
    },
    close() {
      master?.disconnect();
      audio.dispose();
      ctx = master = null;
    },
  };
}
