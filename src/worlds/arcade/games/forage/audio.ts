import { acquireAudio, sharedAudio } from "../../../../engine/audio";

const LEVEL = 0.2;

export class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private release = acquireAudio();
  private nextCall = 2;
  muted = false;

  get started() {
    return this.ctx !== null;
  }

  start() {
    const ctx = sharedAudio();
    if (!ctx || ctx === this.ctx) return;
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : LEVEL;
    this.master.connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(muted ? 0 : LEVEL, this.ctx.currentTime, 0.05);
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, slide = freq, delay = 0) {
    const { ctx, master } = this;
    if (!ctx || !master || this.muted) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(slide, t + dur);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(gain, t + Math.min(0.02, dur / 4));
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(env).connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  private burst(dur: number, freq: number, q: number, gain: number, type: BiquadFilterType = "bandpass", delay = 0, sweep = freq) {
    const { ctx, master, noise } = this;
    if (!ctx || !master || !noise || this.muted) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freq, t);
    filter.frequency.exponentialRampToValueAtTime(sweep, t + dur);
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(env).connect(master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }

  step() {
    this.burst(0.07, 900 + Math.random() * 900, 1.1, 0.22);
    this.burst(0.05, 2600 + Math.random() * 1200, 2, 0.08, "bandpass", 0.02);
  }

  pluck() {
    this.burst(0.05, 2400, 1, 0.25, "bandpass", 0, 600);
    this.tone(523, 0.12, "triangle", 0.22, 784, 0.03);
    this.tone(1046, 0.25, "sine", 0.1, 1046, 0.11);
  }

  squish() {
    this.burst(0.18, 900, 3, 0.35, "lowpass", 0, 220);
    this.tone(200, 0.14, "sine", 0.1, 110);
  }

  turn() {
    this.burst(0.28, 500, 0.8, 0.12, "bandpass", 0, 1800);
  }

  pop() {
    this.tone(320, 0.09, "sine", 0.1, 680);
  }

  open() {
    this.burst(0.2, 1500, 0.7, 0.1, "bandpass", 0, 3200);
    this.tone(392, 0.18, "sine", 0.07, 523);
  }

  lantern() {
    this.burst(0.14, 4200, 0.7, 0.25, "highpass");
    this.burst(0.5, 300, 1, 0.12, "lowpass", 0.08, 900);
    this.tone(147, 1.4, "sine", 0.05, 147, 0.1);
  }

  deadly() {
    this.tone(147, 2.2, "sawtooth", 0.07, 98);
    this.tone(155.6, 2.2, "sine", 0.12, 104);
    this.burst(1.2, 200, 1, 0.15, "lowpass", 0.1, 80);
  }

  chime() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.5, "sine", 0.09, f, i * 0.11));
  }

  ambience(dt: number, sun: number) {
    if (!this.ctx) return;
    this.nextCall -= dt;
    if (this.nextCall > 0) return;
    this.nextCall = 2.5 + Math.random() * 5;
    if (sun > 0.3) {
      const base = 2400 + Math.random() * 1400;
      for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) this.tone(base, 0.08, "sine", 0.025 * sun, base * 1.35, i * 0.12);
    } else {
      const base = 4300 + Math.random() * 500;
      for (let i = 0; i < 6; i++) this.tone(base, 0.035, "triangle", 0.012, base, i * 0.06);
    }
  }

  dispose() {
    this.master?.disconnect();
    this.release();
    this.ctx = null;
    this.master = null;
  }
}
