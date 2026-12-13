import { createWorldAudio } from "../../engine/audio";
import { setJugMuted } from "../../engine/props/jug";

export type Sound = ReturnType<typeof createSound>;

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];

export function createSound() {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let isMuted = false;
  const audio = createWorldAudio();

  const ensure = () => {
    const shared = audio.ctx;
    if (!shared || ctx === shared) return;
    ctx = shared;
    master = ctx.createGain();
    master.gain.value = isMuted ? 0 : 0.22;
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  };

  const envelope = (gain: GainNode, at: number, peak: number, attack: number, decay: number) => {
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  };

  const burst = (filter: BiquadFilterType, freq: number, q: number, peak: number, decay: number, sweepTo?: number) => {
    ensure();
    if (!ctx || !master || !noise || isMuted) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.playbackRate.value = 0.6 + Math.random() * 0.5;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + decay);
    f.Q.value = q;
    const g = ctx.createGain();
    envelope(g, t, peak, 0.008, decay);
    src.connect(f).connect(g).connect(master);
    src.start(t, Math.random() * 0.5, decay + 0.05);
  };

  const tone = (type: OscillatorType, from: number, to: number, peak: number, decay: number, delay = 0) => {
    ensure();
    if (!ctx || !master || isMuted) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + decay);
    const g = ctx.createGain();
    envelope(g, t, peak, 0.01, decay);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + decay + 0.05);
  };

  return {
    unlock() {
      ensure();
    },
    suspend() {
      audio.hold("pause", true);
    },
    resume() {
      audio.hold("pause", false);
    },
    hold: (reason: string, on: boolean) => audio.hold(reason, on),
    setMuted(value: boolean) {
      isMuted = value;
      audio.hold("mute", value);
      setJugMuted(value);
      if (master && ctx) master.gain.setTargetAtTime(value ? 0 : 0.22, ctx.currentTime, 0.05);
    },
    step() {
      burst("bandpass", 900 + Math.random() * 500, 1.2, 0.12, 0.09);
    },
    jump() {
      burst("lowpass", 500, 0.8, 0.12, 0.35, 2400);
    },
    land(speed: number) {
      const k = Math.min(1, speed / 7);
      burst("lowpass", 700, 0.7, 0.08 + 0.3 * k, 0.25 + 0.2 * k);
      tone("sine", 110, 45, 0.15 + 0.35 * k, 0.3);
    },
    kick(speed: number) {
      const k = Math.min(1, speed / 6);
      tone("triangle", 210, 70, 0.25 + 0.3 * k, 0.18);
      burst("bandpass", 1400, 2, 0.12 * k, 0.12);
    },
    knock() {
      tone("sine", 520, 380, 0.3, 0.6);
      tone("sine", 780, 600, 0.15, 0.5, 0.02);
    },
    plant() {
      tone("triangle", 160, 60, 0.4, 0.25);
      burst("lowpass", 900, 0.8, 0.2, 0.3);
      tone("sine", 660, 880, 0.08, 0.25, 0.12);
    },
    wheel() {
      for (let i = 0; i < 6; i++) tone("square", 1300 + i * 90, 900, 0.025, 0.05, i * 0.2);
    },
    refuse() {
      tone("square", 150, 110, 0.14, 0.09);
      tone("square", 150, 110, 0.1, 0.09, 0.11);
      burst("bandpass", 2400, 4, 0.08, 0.06);
    },
    latch() {
      tone("square", 240, 120, 0.12, 0.12);
      tone("triangle", 1800, 1500, 0.08, 0.25, 0.03);
    },
    creak() {
      tone("sawtooth", 90, 140, 0.05, 1.1);
    },
    clang(strength: number) {
      const k = Math.min(1, strength / 4);
      [1, 2.76, 5.4].forEach((m, i) => tone("triangle", 180 * m, 175 * m, (0.3 * k) / (i + 1), 0.7 - i * 0.15));
      tone("sine", 70, 40, 0.4 * k, 0.5);
    },
    jug(index: number) {
      const f = 196 * Math.pow(2, SCALE[index % SCALE.length] / 12);
      tone("sine", f * 1.25, f, 0.35, 0.5);
      tone("sine", f * 2.01, f * 2, 0.08, 0.35);
      burst("bandpass", f * 3, 6, 0.05, 0.15);
    },
    tune() {
      [0, 2, 4, 5, 6, 7].forEach((n, i) => {
        const f = 196 * Math.pow(2, SCALE[n] / 12);
        tone("sine", f * 1.25, f, 0.3, 0.6, i * 0.16);
      });
    },
    found() {
      [660, 880, 1320].forEach((f, i) => tone("sine", f, f * 0.99, 0.12, 0.35, i * 0.09));
    },
    tick() {
      tone("square", 1250, 1150, 0.04, 0.06);
    },
    cancel() {
      tone("triangle", 520, 260, 0.12, 0.22);
    },
    fizzle() {
      [0, 0.09, 0.22].forEach((d, i) => tone("square", 340 - i * 70, 110, 0.05 / (i + 1), 0.07, d));
      burst("highpass", 2600, 0.7, 0.06, 0.3, 900);
    },
    boing() {
      tone("sine", 160, 640, 0.35, 0.5);
      tone("triangle", 320, 1280, 0.12, 0.45, 0.03);
    },
    whoosh(duration: number) {
      burst("bandpass", 300, 1.5, 0.25, duration, 90);
    },
    close() {
      master?.disconnect();
      audio.dispose();
      ctx = master = null;
    },
  };
}
