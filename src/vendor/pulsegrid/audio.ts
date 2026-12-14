import { followMute } from "../../engine/audio/context";
export function mtof(m: number) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

const NOTE_OFFSETS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function midi(name: string) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name.trim());
  if (!m) throw new Error(`bad note name: ${name}`);
  const accidental = m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0;
  return (Number(m[3]) + 1) * 12 + NOTE_OFFSETS[m[1]] + accidental;
}

export type Part = "lead" | "arp" | "bass" | "pad" | "kick" | "snare" | "hat" | "crash";

export interface TimelineEvent {
  t: number;
  part: Part;
  midi?: number;
  dur: number;
  gain?: number;
  open?: boolean;
}

const SCHED_INTERVAL_MS = 25;
const SCHED_LOOKAHEAD_S = 0.12;
const MASTER = 1;
const MUSIC = 0.105;

type Envelope = { peak?: number; a?: number; d?: number; s?: number; r?: number; dur?: number };

export class AudioEngine {
  ctx: AudioContext;
  musicBus: GainNode;
  sfxBus: GainNode;
  private master: GainNode;
  private noise: AudioBuffer;
  private timer: ReturnType<typeof setInterval> | null = null;
  private events: TimelineEvent[] | null = null;
  private index = 0;
  private startTime = 0;
  private voices: AudioScheduledSourceNode[] = [];

  constructor() {
    this.ctx = new AudioContext({ latencyHint: "interactive" });
    this.master = this.ctx.createGain();
    this.master.gain.value = MASTER;
    this.master.connect(followMute(this.ctx));
    const limiter = this.ctx.createDynamicsCompressor();
    limiter.threshold.value = -8;
    limiter.knee.value = 6;
    limiter.ratio.value = 9;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.2;
    limiter.connect(this.master);
    this.musicBus = this.ctx.createGain();
    this.sfxBus = this.ctx.createGain();
    this.musicBus.gain.value = MUSIC;
    this.sfxBus.gain.value = 0.6;
    this.musicBus.connect(limiter);
    this.sfxBus.connect(limiter);
    this.noise = this.makeNoise(2);
  }

  get now() {
    return this.ctx.currentTime;
  }

  get latency() {
    const out = this.ctx.outputLatency;
    const l = Number.isFinite(out) && out > 0 ? out : this.ctx.baseLatency || 0;
    return Math.min(Math.max(l, 0), 0.25);
  }

  suspend() {
    this.halt();
    void this.ctx.suspend();
  }

  resume() {
    void this.ctx.resume();
    if (this.events && this.timer === null) this.timer = setInterval(() => this.pump(), SCHED_INTERVAL_MS);
  }

  private halt() {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  close() {
    this.stopTimeline(false);
    void this.ctx.close();
  }

  private makeNoise(seconds: number) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = white * 0.7 + last * 1.6;
    }
    return buf;
  }

  private track(node: AudioScheduledSourceNode) {
    this.voices.push(node);
    if (this.voices.length > 400) this.voices.splice(0, 200);
  }

  private noiseSource(time: number) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    src.start(time, Math.random() * 1.5);
    this.track(src);
    return src;
  }

  private adsr(gain: GainNode, t: number, { peak = 1, a = 0.006, d = 0.09, s = 0.6, r = 0.12, dur = 0.2 }: Envelope) {
    const g = gain.gain;
    const floor = 0.0001;
    const top = Math.max(peak, 0.0002);
    const sus = Math.max(peak * s, 0.0002);
    const body = Math.max(dur, a + d + 0.01);
    g.setValueAtTime(floor, t);
    g.exponentialRampToValueAtTime(top, t + a);
    g.exponentialRampToValueAtTime(sus, t + a + d);
    g.setValueAtTime(sus, t + body);
    g.exponentialRampToValueAtTime(floor, t + body + r);
    return t + body + r + 0.02;
  }

  private osc(type: OscillatorType, freq: number, time: number, detuneCents = 0) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    if (detuneCents) o.detune.value = detuneCents;
    o.start(time);
    this.track(o);
    return o;
  }

  lead(time: number, note: number, dur: number, gain = 0.22, bus = this.musicBus) {
    const f = mtof(note);
    const amp = this.ctx.createGain();
    const filt = this.ctx.createBiquadFilter();
    filt.type = "lowpass";
    filt.Q.value = 7;
    filt.frequency.setValueAtTime(Math.min(f * 9, 7000), time);
    filt.frequency.exponentialRampToValueAtTime(Math.min(f * 3.2, 3200), time + dur * 0.9 + 0.05);
    const end = this.adsr(amp, time, { peak: gain, a: 0.008, d: 0.12, s: 0.62, r: 0.17, dur });
    filt.connect(amp).connect(bus);
    for (const cents of [-7, 7]) {
      const o = this.osc("sawtooth", f, time, cents);
      o.connect(filt);
      o.stop(end);
    }
    const shimmer = this.osc("square", f * 2, time, 4);
    const shimmerGain = this.ctx.createGain();
    shimmerGain.gain.value = 0.16;
    shimmer.connect(shimmerGain).connect(filt);
    shimmer.stop(end);
    return end;
  }

  pluck(time: number, note: number, dur: number, gain = 0.13, bus = this.musicBus) {
    const f = mtof(note);
    const amp = this.ctx.createGain();
    const filt = this.ctx.createBiquadFilter();
    filt.type = "lowpass";
    filt.Q.value = 3;
    filt.frequency.setValueAtTime(Math.min(f * 11, 8500), time);
    filt.frequency.exponentialRampToValueAtTime(Math.min(f * 2.2, 2200), time + 0.16);
    const end = this.adsr(amp, time, { peak: gain, a: 0.002, d: 0.1, s: 0.14, r: 0.09, dur: Math.min(dur, 0.22) });
    filt.connect(amp).connect(bus);
    const o = this.osc("triangle", f, time);
    const o2 = this.osc("sawtooth", f, time, 9);
    const o2g = this.ctx.createGain();
    o2g.gain.value = 0.5;
    o.connect(filt);
    o2.connect(o2g).connect(filt);
    o.stop(end);
    o2.stop(end);
    return end;
  }

  bass(time: number, note: number, dur: number, gain = 0.3, bus = this.musicBus) {
    const f = mtof(note);
    const amp = this.ctx.createGain();
    const filt = this.ctx.createBiquadFilter();
    filt.type = "lowpass";
    filt.Q.value = 9;
    filt.frequency.setValueAtTime(Math.min(f * 7, 2400), time);
    filt.frequency.exponentialRampToValueAtTime(Math.max(f * 1.6, 90), time + Math.min(dur, 0.5));
    const end = this.adsr(amp, time, { peak: gain, a: 0.004, d: 0.11, s: 0.5, r: 0.07, dur });
    filt.connect(amp).connect(bus);
    const saw = this.osc("sawtooth", f, time);
    saw.connect(filt);
    saw.stop(end);
    const sub = this.osc("sine", f / 2, time);
    const subG = this.ctx.createGain();
    subG.gain.value = 0.85;
    sub.connect(subG).connect(amp);
    sub.stop(end);
    return end;
  }

  pad(time: number, note: number, dur: number, gain = 0.085, bus = this.musicBus) {
    const f = mtof(note);
    const amp = this.ctx.createGain();
    const filt = this.ctx.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.value = Math.min(f * 5, 1800);
    filt.Q.value = 1;
    const end = this.adsr(amp, time, { peak: gain, a: 0.35, d: 0.3, s: 0.85, r: 0.7, dur });
    filt.connect(amp).connect(bus);
    for (const cents of [-11, 0, 11]) {
      const o = this.osc("sawtooth", f, time, cents);
      o.connect(filt);
      o.stop(end);
    }
    return end;
  }

  kick(time: number, gain = 0.82, bus = this.musicBus) {
    const amp = this.ctx.createGain();
    amp.connect(bus);
    const o = this.osc("sine", 150, time);
    o.frequency.setValueAtTime(150, time);
    o.frequency.exponentialRampToValueAtTime(44, time + 0.11);
    const g = amp.gain;
    g.setValueAtTime(0.0001, time);
    g.exponentialRampToValueAtTime(gain, time + 0.004);
    g.exponentialRampToValueAtTime(0.0001, time + 0.34);
    o.connect(amp);
    o.stop(time + 0.38);
    const click = this.noiseSource(time);
    const hp = this.ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 1200;
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(gain * 0.22, time);
    cg.gain.exponentialRampToValueAtTime(0.0001, time + 0.025);
    click.connect(hp).connect(cg).connect(bus);
    click.stop(time + 0.05);
  }

  snare(time: number, gain = 0.42, bus = this.musicBus) {
    const src = this.noiseSource(time);
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1900;
    bp.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.19);
    src.connect(bp).connect(g).connect(bus);
    src.stop(time + 0.22);
    const body = this.osc("triangle", 190, time);
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(gain * 0.55, time);
    bg.gain.exponentialRampToValueAtTime(0.0001, time + 0.1);
    body.connect(bg).connect(bus);
    body.stop(time + 0.12);
  }

  hat(time: number, gain = 0.17, open = false, bus = this.musicBus) {
    const src = this.noiseSource(time);
    const hp = this.ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 7800;
    const g = this.ctx.createGain();
    const tail = open ? 0.26 : 0.045;
    g.gain.setValueAtTime(gain, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + tail);
    src.connect(hp).connect(g).connect(bus);
    src.stop(time + tail + 0.03);
  }

  crash(time: number, gain = 0.3, bus = this.musicBus) {
    const src = this.noiseSource(time);
    const hp = this.ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 4200;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 1.3);
    src.connect(hp).connect(g).connect(bus);
    src.stop(time + 1.4);
  }

  hitSfx(quality = 0) {
    const t = this.now + 0.001;
    const src = this.noiseSource(t);
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 2600 + quality * 900;
    bp.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(1.15, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    src.connect(bp).connect(g).connect(this.sfxBus);
    src.stop(t + 0.06);
    const o = this.osc("sine", 900 + quality * 340, t);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.5, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    o.connect(og).connect(this.sfxBus);
    o.stop(t + 0.06);
  }

  missSfx() {
    const t = this.now + 0.001;
    const o = this.osc("sine", 150, t);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.12);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.47, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    o.connect(g).connect(this.sfxBus);
    o.stop(t + 0.16);
  }

  tick(time: number, accent = false) {
    const o = this.osc("square", accent ? 1400 : 950, time);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(accent ? 0.23 : 0.16, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.06);
    o.connect(g).connect(this.sfxBus);
    o.stop(time + 0.08);
  }

  blip(freq: number, dur: number, type: OscillatorType = "triangle", gain = 0.3, slide = freq, at = 0) {
    const t = this.now + 0.001 + at;
    const o = this.osc(type, freq, t);
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.sfxBus);
    o.stop(t + dur + 0.02);
  }

  playTimeline(events: TimelineEvent[], startTime: number, from = 0) {
    this.stopTimeline(false);
    this.events = events;
    this.startTime = startTime;
    this.index = 0;
    while (this.index < events.length && events[this.index].t < from) this.index++;
    this.musicBus.gain.cancelScheduledValues(this.now);
    this.musicBus.gain.setTargetAtTime(MUSIC, this.now, 0.01);
    this.timer = setInterval(() => this.pump(), SCHED_INTERVAL_MS);
    this.pump();
  }

  private pump() {
    if (!this.events) return;
    const horizon = this.now + SCHED_LOOKAHEAD_S - this.startTime;
    while (this.index < this.events.length && this.events[this.index].t <= horizon) {
      const e = this.events[this.index++];
      this.fire(e, Math.max(this.startTime + e.t, this.now + 0.002));
    }
  }

  private fire(e: TimelineEvent, when: number) {
    switch (e.part) {
      case "lead":
        this.lead(when, e.midi!, e.dur, e.gain ?? 0.22);
        break;
      case "arp":
        this.pluck(when, e.midi!, e.dur, e.gain ?? 0.12);
        break;
      case "bass":
        this.bass(when, e.midi!, e.dur, e.gain ?? 0.3);
        break;
      case "pad":
        this.pad(when, e.midi!, e.dur, e.gain ?? 0.085);
        break;
      case "kick":
        this.kick(when, e.gain ?? 0.82);
        break;
      case "snare":
        this.snare(when, e.gain ?? 0.42);
        break;
      case "hat":
        this.hat(when, e.gain ?? 0.17, !!e.open);
        break;
      case "crash":
        this.crash(when, e.gain ?? 0.3);
        break;
    }
  }

  stopTimeline(fade = true) {
    this.halt();
    this.events = null;
    const t = this.now;
    if (fade) {
      this.musicBus.gain.cancelScheduledValues(t);
      this.musicBus.gain.setTargetAtTime(0.0001, t, 0.015);
    }
    for (const v of this.voices) v.stop(t + (fade ? 0.06 : 0));
    this.voices.length = 0;
  }
}
