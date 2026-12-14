import { quantumStart } from "../../engine/audio/oscillator";
import { createWorldAudio } from "../../engine/audio";

export type Sound =
  | "tick"
  | "set"
  | "rattle"
  | "bolt"
  | "hiss"
  | "ratchet"
  | "swing"
  | "thud"
  | "step"
  | "creak"
  | "bang"
  | "slide"
  | "thump"
  | "clap"
  | "iris"
  | "odometer"
  | "lamp"
  | "chirp"
  | "rung"
  | "hatch"
  | "whoosh";

const TRIM: Record<Sound, number> = {
  tick: 7.3,
  rattle: 2,
  thud: 0.5,
  thump: 2.5,
  odometer: 26.5,
  set: 10.7,
  ratchet: 22.2,
  bolt: 3.8,
  hiss: 12.3,
  swing: 6.7,
  step: 25.5,
  creak: 27.9,
  bang: 8.9,
  slide: 20,
  clap: 12.3,
  iris: 27.5,
  lamp: 10.6,
  chirp: 16.5,
  rung: 11.3,
  hatch: 6.4,
  whoosh: 25.1,
};

export class VaultAudio {
  private ctx: AudioContext | null = null;
  private audio = createWorldAudio();
  private master!: GainNode;
  private room!: GainNode;
  private noise!: AudioBuffer;
  private drone: AudioScheduledSourceNode[] = [];
  private dripTimer = 0;
  private level = 1;

  get ready() {
    return this.ctx !== null;
  }

  wake() {
    const ctx = this.audio.ctx;
    if (!ctx || this.ctx === ctx) return;
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.32;
    this.master.connect(ctx.destination);
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.21;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.32;
    const damp = ctx.createBiquadFilter();
    damp.type = "lowpass";
    damp.frequency.value = 1800;
    this.room = ctx.createGain();
    this.room.gain.value = 0.35;
    this.room.connect(delay);
    delay.connect(damp);
    damp.connect(feedback);
    feedback.connect(delay);
    damp.connect(this.master);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.startDrone();
  }

  pause(hidden: boolean) {
    this.audio.hold("pause", hidden);
  }

  destroy() {
    window.clearTimeout(this.dripTimer);
    for (const o of this.drone) o.stop();
    this.drone = [];
    this.master?.disconnect();
    this.audio.dispose();
    this.ctx = null;
  }

  private startDrone() {
    const ctx = this.ctx!;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.linearRampToValueAtTime(0.044, ctx.currentTime + 3);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 220;
    lp.connect(gain);
    gain.connect(this.master);
    for (const f of [55, 55.4, 82.6]) {
      const o = ctx.createOscillator();
      o.frequency.value = f;
      o.connect(lp);
      o.start();
      this.drone.push(o);
    }
    const drip = () => {
      if (!this.ctx) return;
      if (this.ctx.state === "running") this.drip();
      this.dripTimer = window.setTimeout(drip, 4000 + Math.random() * 7000);
    };
    this.dripTimer = window.setTimeout(drip, 2500);
  }

  private drip() {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = this.env(t, 0.004, 0.09, 0.028);
    o.frequency.setValueAtTime(1500 + Math.random() * 900, t);
    o.frequency.exponentialRampToValueAtTime(700, t + 0.08);
    o.connect(g);
    g.connect(this.master);
    g.connect(this.room);
    o.start(t);
    o.stop(t + 0.15);
  }

  private env(t: number, attack: number, decay: number, peak: number) {
    const g = this.ctx!.createGain();
    g.gain.value = 0;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    return g;
  }

  private tone(t: number, type: OscillatorType, f0: number, f1: number, dur: number, peak: number, wet = 0.5) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f0;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = this.env(t, Math.min(0.006, dur / 4), dur, peak * this.level);
    o.connect(g);
    this.out(g, wet);
    o.start(quantumStart(ctx, t));
    o.stop(t + dur + 0.05);
  }

  private hiss(t: number, type: BiquadFilterType, f0: number, f1: number, dur: number, peak: number, q = 1, wet = 0.5, attack = 0.004) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = this.env(t, attack, dur, peak * this.level);
    src.connect(f);
    f.connect(g);
    this.out(g, wet);
    src.start(t, Math.random() * 0.5);
    src.stop(t + attack + dur + 0.05);
  }

  private out(node: AudioNode, wet: number) {
    node.connect(this.master);
    if (wet > 0) {
      const send = this.ctx!.createGain();
      send.gain.value = wet;
      node.connect(send);
      send.connect(this.room);
    }
  }

  play(sound: Sound, intensity = 1) {
    if (!this.ctx || this.ctx.state !== "running") return;
    const t = this.ctx.currentTime + 0.005;
    const v = intensity;
    this.level = 10 ** (TRIM[sound] / 20);
    switch (sound) {
      case "tick":
        this.hiss(t, "highpass", 4200, 3000, 0.012, 0.35 * v, 1, 0.2);
        this.tone(t, "triangle", 2900, 2200, 0.025, 0.12 * v, 0.2);
        break;
      case "set":
        this.tone(t, "square", 880, 620, 0.05, 0.08, 0.6);
        this.tone(t, "triangle", 1340, 1100, 0.07, 0.12, 0.6);
        this.hiss(t, "bandpass", 2400, 1600, 0.04, 0.4, 3, 0.6);
        this.tone(t + 0.05, "sine", 300, 180, 0.12, 0.2, 0.6);
        break;
      case "rattle":
        for (let i = 0; i < 7; i++) {
          const s = t + i * 0.07 + Math.random() * 0.02;
          this.hiss(s, "bandpass", 900 + Math.random() * 900, 500, 0.05, 0.5, 4, 0.7);
          this.tone(s, "square", 220 + Math.random() * 120, 120, 0.06, 0.05, 0.7);
        }
        this.tone(t, "sine", 110, 50, 0.4, 0.4, 0.8);
        break;
      case "bolt":
        this.tone(t, "sine", 170 * v, 45, 0.22, 0.55, 0.9);
        this.hiss(t, "bandpass", 700, 220, 0.14, 0.6, 2, 0.9);
        this.tone(t + 0.03, "square", 420 * v, 260, 0.05, 0.05, 0.9);
        break;
      case "hiss":
        this.hiss(t, "highpass", 5200, 2600, 1.1, 0.16, 0.7, 0.4, 0.02);
        break;
      case "ratchet":
        for (let i = 0; i < 16; i++) {
          const u = i / 15;
          const s = t + 1.35 * (u * u * 0.4 + u * 0.6);
          this.hiss(s, "bandpass", 3200, 2400, 0.018, 0.28 * (1 - u * 0.5), 5, 0.3);
        }
        break;
      case "swing": {
        this.hiss(t, "lowpass", 160, 90, 4.2 * v, 0.6, 1, 1, 0.8);
        const ctx = this.ctx;
        const o = ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = 62;
        o.frequency.setValueAtTime(62, t);
        o.frequency.linearRampToValueAtTime(48, t + 3.6 * v);
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.Q.value = 14;
        bp.frequency.setValueAtTime(500, t);
        bp.frequency.exponentialRampToValueAtTime(1300, t + 1.3 * v);
        bp.frequency.exponentialRampToValueAtTime(700, t + 3.6 * v);
        const g = this.env(t, 0.6, 3.2 * v, 0.07 * this.level);
        o.connect(bp);
        bp.connect(g);
        this.out(g, 0.8);
        o.start(quantumStart(ctx, t));
        o.stop(t + 4.2 * v);
        this.tone(t + 3.7 * v, "sine", 80, 34, 0.5, 0.5, 1);
        break;
      }
      case "thud":
        this.tone(t, "sine", 95, 30, 0.32, 0.7 * v, 0.6);
        this.hiss(t, "lowpass", 500, 120, 0.25, 0.5 * v, 1, 0.6);
        break;
      case "step":
        this.hiss(t, "lowpass", 380 + Math.random() * 160, 150, 0.08, 0.16 * v, 1, 0.3);
        this.tone(t, "sine", 70 + Math.random() * 15, 45, 0.08, 0.1 * v, 0.2);
        break;
      case "creak":
        for (let i = 0; i < 3; i++) this.tone(t + i * 0.13, "sawtooth", 300 + i * 90, 520 + i * 60, 0.12, 0.025, 0.6);
        break;
      case "bang":
        this.hiss(t, "bandpass", 900, 300, 0.12, 0.6 * v, 1.5, 0.8);
        this.tone(t, "sine", 160, 70, 0.15, 0.35 * v, 0.8);
        break;
      case "slide":
        this.hiss(t, "bandpass", 300, 1400, 0.55, 0.22, 1.5, 0.4, 0.15);
        this.tone(t, "sine", 220, 440, 0.6, 0.035, 0.2);
        break;
      case "thump":
        this.tone(t, "sine", 120, 55, 0.25, 0.45, 0.8);
        this.tone(t + 0.11, "sine", 110, 50, 0.25, 0.4, 0.8);
        this.hiss(t, "lowpass", 900, 200, 0.18, 0.3, 1, 0.7);
        break;
      case "clap":
        for (const d of [0, 0.012, 0.024]) this.hiss(t + d, "bandpass", 1300, 900, 0.07, 0.6, 1.6, 0.9);
        this.tone(t, "sine", 330, 260, 0.08, 0.06, 0.4);
        break;
      case "iris":
        this.tone(t, "sawtooth", 90, 240, 0.7, 0.03, 0.4);
        for (let i = 0; i < 6; i++) this.hiss(t + 0.08 + i * 0.09, "bandpass", 4200, 3300, 0.02, 0.25, 6, 0.3);
        break;
      case "odometer":
        this.hiss(t, "bandpass", 5200, 4200, 0.01, 0.18 * v, 6, 0.1);
        break;
      case "lamp":
        this.tone(t, "sine", 70, 60, 0.35, 0.18, 0.7);
        this.tone(t, "sawtooth", 120, 120, 0.25, 0.012, 0.3);
        this.hiss(t, "bandpass", 2600, 1800, 0.05, 0.22, 3, 0.5);
        break;
      case "chirp":
        [523.25, 659.25, 783.99, 1046.5, 783.99, 1318.5].forEach((f, i) =>
          this.tone(t + i * 0.075, "square", f, f * 1.001, 0.07, 0.035, 0.3),
        );
        break;
      case "rung":
        for (const [f, a] of [
          [520, 0.1],
          [1213, 0.06],
          [1790, 0.04],
        ])
          this.tone(t, "sine", f * v, f * v * 0.995, 0.3, a, 0.7);
        break;
      case "hatch":
        this.tone(t, "sine", 140, 50, 0.35, 0.5, 0.9);
        this.hiss(t, "bandpass", 800, 200, 0.3, 0.5, 1.2, 0.9);
        this.hiss(t + 0.15, "highpass", 2000, 4000, 0.8, 0.05, 0.7, 0.2, 0.3);
        break;
      case "whoosh":
        this.hiss(t, "bandpass", 300, 1600, 0.6, 0.2, 1.2, 0.3, 0.3);
        break;
    }
  }
}
