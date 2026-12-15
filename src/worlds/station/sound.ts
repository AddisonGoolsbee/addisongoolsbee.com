import { quantumStart } from "../../engine/audio/oscillator";
import { createWorldAudio, type Ear, type XYZ } from "../../engine/audio";

export type Cue =
  | "click"
  | "stop"
  | "clunk"
  | "bolt"
  | "deny"
  | "relief"
  | "equal"
  | "rumble"
  | "breaker"
  | "trip"
  | "dead"
  | "pry"
  | "clatter"
  | "pickup"
  | "whoosh"
  | "thud"
  | "chirp"
  | "purr"
  | "beep"
  | "spin"
  | "launch"
  | "over"
  | "under"
  | "open";

export const TAPE = { steps: [0, 4, 7, 9, 7, 4, 2, 4, 0], gap: 0.26, lean: 0.003 };
export const LEVEL = 0.3;
export const AFTER_DENY = 0.3;
export const AFTER_PRESSURE = 0.45;

export const TRIM: Record<Cue, number> = {
  click: 14.5,
  stop: 11.8,
  clunk: 3.9,
  bolt: 4.4,
  deny: 13.6,
  relief: 8,
  equal: 5.4,
  rumble: 18.1,
  breaker: 5.9,
  trip: 5.2,
  dead: 38.2,
  pry: 20.2,
  clatter: 15.2,
  pickup: 16.9,
  whoosh: 19.7,
  thud: 8.7,
  chirp: 18.2,
  purr: 12.9,
  beep: 15.2,
  spin: 10.8,
  launch: 7.3,
  over: 11.3,
  under: 8.1,
  open: 16.2,
};

export class StationSound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private hiss: { gain: GainNode; filter: BiquadFilterNode } | null = null;
  private hum: { gain: GainNode; osc: OscillatorNode[] } | null = null;
  private out!: AudioNode;
  private audio = createWorldAudio();
  private sources: AudioScheduledSourceNode[] = [];
  private pressureAt = -1;

  get awake() {
    return this.ctx !== null;
  }

  wake() {
    const ctx = this.audio.ctx;
    if (!ctx || this.ctx === ctx) return;
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = LEVEL;
    this.master.connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 3200;
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
    this.sources.push(src);
    this.hiss = { gain, filter };

    const humGain = ctx.createGain();
    humGain.gain.value = 0;
    const humFilter = ctx.createBiquadFilter();
    humFilter.type = "lowpass";
    humFilter.frequency.value = 320;
    const osc = [55, 110.4, 165.7].map((f, i) => {
      const o = ctx.createOscillator();
      o.type = i === 0 ? "sine" : "triangle";
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = i === 0 ? 0.5 : 0.18;
      o.connect(g).connect(humFilter);
      o.start();
      return o;
    });
    humFilter.connect(humGain).connect(this.master);
    this.sources.push(...osc);
    this.hum = { gain: humGain, osc };
  }

  get ready() {
    return this.ctx !== null;
  }

  pause(on: boolean) {
    this.audio.hold("pause", on);
  }

  listen(source: () => Ear) {
    this.audio.listen(source);
  }

  release() {
    this.setHiss(0, 0);
    this.setHum(0);
    this.audio.hold("pause", false);
  }

  setHiss(level: number, pitch = 1) {
    if (!this.ctx || !this.hiss) return;
    const t = this.ctx.currentTime;
    this.hiss.gain.gain.setTargetAtTime(Math.min(0.12, level * 0.12), t, 0.08);
    this.hiss.filter.frequency.setTargetAtTime(1800 + 2600 * pitch, t, 0.1);
  }

  setHum(level: number) {
    if (!this.ctx || !this.hum) return;
    const t = this.ctx.currentTime;
    this.hum.gain.gain.setTargetAtTime(level * 0.19, t, 0.4);
    this.hum.osc[0].frequency.setTargetAtTime(50 + level * 8, t, 0.6);
  }

  private env(at: number, peak: number, attack: number, decay: number) {
    const g = this.ctx!.createGain();
    g.gain.value = 0;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
    g.connect(this.out);
    return g;
  }

  private burst(type: BiquadFilterType, freq: number, q: number, peak: number, decay: number, delay = 0, sweep?: number, attack = 0.004) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + decay);
    f.Q.value = q;
    src.connect(f).connect(this.env(t, peak, attack, decay));
    src.start(t, Math.random(), attack + decay + 0.1);
  }

  private tone(type: OscillatorType, from: number, to: number, peak: number, decay: number, delay = 0, attack = 0.006) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = from;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + attack + decay);
    o.connect(this.env(t, peak, attack, decay));
    o.start(quantumStart(ctx, t));
    o.stop(t + attack + decay + 0.05);
  }

  play(cue: Cue, strength = 1, at?: XYZ) {
    if (!this.ctx) return;
    const placed = this.audio.place(this.master, at);
    if (!placed) return;
    const trim = this.ctx.createGain();
    trim.gain.value = 10 ** (TRIM[cue] / 20);
    trim.connect(placed);
    this.out = trim;
    const s = Math.max(0.05, Math.min(1.5, strength));
    const now = this.ctx.currentTime;
    const after = AFTER_DENY + (cue === "open" && this.pressureAt === now ? AFTER_PRESSURE : 0);
    if (cue === "over" || cue === "under") this.pressureAt = now;
    switch (cue) {
      case "click":
        this.burst("highpass", 2600, 1, 0.12, 0.03);
        break;
      case "stop":
        this.tone("triangle", 140, 90, 0.25, 0.18);
        this.burst("bandpass", 900, 2, 0.2, 0.12);
        break;
      case "clunk":
        this.tone("sine", 110, 42, 0.5 * s, 0.35);
        this.burst("lowpass", 700, 1, 0.3 * s, 0.2);
        break;
      case "bolt":
        this.tone("sine", 420, 400, 0.18, 0.4);
        this.tone("sine", 1130, 1100, 0.08, 0.3);
        this.tone("sine", 90, 50, 0.4, 0.2);
        break;
      case "deny":
        this.tone("square", 150, 140, 0.08, 0.12);
        this.tone("square", 110, 100, 0.08, 0.2, 0.14);
        break;
      case "relief":
        this.burst("bandpass", 4200, 1.4, 0.5, 0.9, 0, 1500);
        this.tone("sine", 1900, 1300, 0.08, 0.8, 0.02, 0.05);
        break;
      case "equal":
        [0, 4, 7].forEach((n, i) => this.tone("sine", 523 * 2 ** (n / 12), 523 * 2 ** (n / 12), 0.12, 0.6, i * 0.09));
        break;
      case "rumble":
        this.burst("lowpass", 300, 0.7, 0.5, 1.6, 0, 90);
        this.tone("sawtooth", 46, 38, 0.06, 1.4, 0, 0.2);
        break;
      case "breaker":
        this.tone("sine", 160, 60, 0.45, 0.16);
        this.burst("bandpass", 1800, 3, 0.25, 0.05);
        break;
      case "trip":
        this.burst("bandpass", 2400, 0.6, 0.6, 0.35);
        this.burst("highpass", 5000, 0.5, 0.25, 0.6, 0.05);
        this.tone("sine", 80, 40, 0.5, 0.4);
        break;
      case "dead":
        this.burst("bandpass", 600, 4, 0.18, 0.06);
        break;
      case "pry":
        this.tone("sawtooth", 220, 330, 0.05, 0.25, 0, 0.1);
        this.burst("bandpass", 1500, 6, 0.2, 0.2);
        break;
      case "clatter":
        for (let i = 0; i < 4; i++) this.tone("triangle", 600 + Math.random() * 500, 300, 0.12 * s, 0.1, i * 0.07);
        break;
      case "pickup":
        this.tone("sine", 660, 990, 0.12, 0.12);
        break;
      case "whoosh":
        this.burst("bandpass", 200, 0.8, 0.5, 1.1, 0, 1600);
        break;
      case "thud":
        this.tone("sine", 90 + 60 * s, 40, 0.35 * s, 0.22);
        this.burst("lowpass", 900, 1, 0.2 * s, 0.1);
        break;
      case "chirp":
        this.tone("sine", 900 + Math.random() * 300, 1700 + Math.random() * 500, 0.06, 0.16);
        this.tone("sine", 1500, 1100, 0.05, 0.14, 0.17);
        break;
      case "purr":
        for (let i = 0; i < 6; i++) this.tone("sine", 70, 64, 0.12, 0.12, i * 0.13, 0.04);
        break;
      case "beep":
        this.tone("square", 880, 880, 0.04, 0.08);
        break;
      case "spin":
        this.tone("sine", 220, 660, 0.12, 0.5, 0, 0.05);
        break;
      case "launch":
        this.burst("lowpass", 1200, 0.8, 0.7, 2.4, 0, 120);
        this.tone("sawtooth", 70, 30, 0.12, 2.2, 0, 0.3);
        break;
      case "over":
        this.burst("bandpass", 2600, 4, 0.3, 0.2, after, 5200, 0.22);
        this.tone("sine", 1150, 1750, 0.05, 0.16, after, 0.2);
        break;
      case "under":
        this.tone("triangle", 300, 170, 0.22, 0.32, after, 0.03);
        this.burst("lowpass", 380, 1, 0.12, 0.2, after);
        break;
      case "open":
        this.burst("bandpass", 700, 1.2, 0.2, 0.42, after, 560, 0.08);
        for (let i = 0; i < 8; i++) this.burst("bandpass", 640, 2, 0.5 * (1 - i * 0.08), 0.06, after + 0.03 + i * 0.055);
        break;
    }
  }

  close() {
    for (const s of this.sources) s.stop();
    this.sources = [];
    this.master?.disconnect();
    this.audio.dispose();
    this.ctx = null;
    this.hiss = this.hum = null;
  }
}
