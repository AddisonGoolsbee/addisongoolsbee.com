type Event =
  | { kind: "set"; t: number; v: number }
  | { kind: "lin"; t: number; v: number }
  | { kind: "exp"; t: number; v: number }
  | { kind: "target"; t: number; v: number; tau: number };

const BLOCK = 128;
const SILENT = new Float32Array(BLOCK);

export class Param {
  private events: Event[] = [];
  private base: number;
  readonly inputs: Node[] = [];
  constructor(v: number, readonly ctx: Context) {
    this.base = v;
  }
  get value() {
    return this.at(this.ctx.currentTime);
  }
  set value(v: number) {
    this.base = v;
    this.events = this.events.filter((e) => e.t > this.ctx.currentTime);
  }
  private add(e: Event) {
    this.events.push(e);
    this.events.sort((a, b) => a.t - b.t);
    return this;
  }
  setValueAtTime(v: number, t: number) {
    return this.add({ kind: "set", t, v });
  }
  private from() {
    const now = this.ctx.currentTime;
    if (!this.events.some((e) => e.t <= now)) this.add({ kind: "set", t: now, v: this.at(now) });
  }
  linearRampToValueAtTime(v: number, t: number) {
    this.from();
    return this.add({ kind: "lin", t, v });
  }
  exponentialRampToValueAtTime(v: number, t: number) {
    this.from();
    return this.add({ kind: "exp", t, v });
  }
  setTargetAtTime(v: number, t: number, tau: number) {
    return this.add({ kind: "target", t, v, tau });
  }
  cancelScheduledValues(t: number) {
    this.events = this.events.filter((e) => e.t < t);
    return this;
  }
  cancelAndHoldAtTime(t: number) {
    const v = this.at(t);
    this.events = this.events.filter((e) => e.t < t);
    return this.setValueAtTime(v, t);
  }
  at(t: number): number {
    let v = this.base;
    let vt = 0;
    let target: { v: number; tau: number } | null = null;
    for (const e of this.events) {
      if (e.t > t) {
        if (target) break;
        const u = (t - vt) / Math.max(1e-9, e.t - vt);
        if (e.kind === "lin") return v + (e.v - v) * u;
        if (e.kind === "exp") return v > 0 && e.v > 0 ? v * (e.v / v) ** u : v;
        break;
      }
      if (target) v = target.v + (v - target.v) * Math.exp(-(e.t - vt) / target.tau);
      target = null;
      if (e.kind === "target") target = { v: e.v, tau: Math.max(1e-6, e.tau) };
      else v = e.v;
      vt = e.t;
    }
    if (target) return target.v + (v - target.v) * Math.exp(-(t - vt) / target.tau);
    return v;
  }
  block(t0: number, rate: number, out: Float32Array) {
    if (!this.events.length) out.fill(this.base);
    else for (let i = 0; i < BLOCK; i++) out[i] = this.at(t0 + i / rate);
    for (const n of this.inputs) {
      const s = n.pull();
      for (let i = 0; i < BLOCK; i++) out[i] += s[i];
    }
    return out;
  }
}

export class Buffer {
  private data: Float32Array[];
  constructor(readonly numberOfChannels: number, readonly length: number, readonly sampleRate: number) {
    this.data = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
  }
  get duration() {
    return this.length / this.sampleRate;
  }
  getChannelData(c: number) {
    return this.data[c];
  }
  copyToChannel(src: Float32Array, c: number) {
    this.data[c].set(src);
  }
}

export class Node {
  readonly inputs: Node[] = [];
  readonly outputs: (Node | Param)[] = [];
  protected out: Float32Array = new Float32Array(BLOCK);
  private stamp = -1;
  onended: (() => void) | null = null;
  constructor(readonly context: Context) {}
  connect<T extends Node | Param>(to: T): T {
    if (to instanceof Param) to.inputs.push(this);
    else to.inputs.push(this);
    this.outputs.push(to);
    return to;
  }
  disconnect() {
    for (const o of this.outputs.splice(0)) {
      const list = o.inputs;
      const i = list.indexOf(this);
      if (i >= 0) list.splice(i, 1);
    }
  }
  addEventListener() {}
  removeEventListener() {}
  protected mix() {
    const m = new Float32Array(BLOCK);
    for (const n of this.inputs) {
      const s = n.pull();
      for (let i = 0; i < BLOCK; i++) m[i] += s[i];
    }
    return m;
  }
  pull(): Float32Array {
    if (this.stamp === this.context.frame) return this.out;
    this.stamp = this.context.frame;
    this.out = this.inputs.length || this instanceof Source ? this.process() : SILENT;
    return this.out;
  }
  protected process(): Float32Array {
    return this.mix();
  }
}

class Gain extends Node {
  gain: Param;
  private g = new Float32Array(BLOCK);
  constructor(c: Context) {
    super(c);
    this.gain = new Param(1, c);
  }
  protected process() {
    const m = this.mix();
    this.gain.block(this.context.currentTime, this.context.sampleRate, this.g);
    for (let i = 0; i < BLOCK; i++) m[i] *= this.g[i];
    return m;
  }
}

abstract class Source extends Node {
  protected startAt = Infinity;
  protected stopAt = Infinity;
  protected offset = 0;
  private ended = false;
  start(t = 0, offset = 0) {
    this.startAt = Math.max(t, 0);
    this.offset = offset;
  }
  stop(t = 0) {
    this.stopAt = t;
  }
  protected live(t: number) {
    const ok = t >= this.startAt && t < this.stopAt;
    if (!ok && t >= this.stopAt && !this.ended) {
      this.ended = true;
      this.onended?.();
      this.disconnect();
    }
    return ok;
  }
  protected idle(t0: number) {
    return t0 + BLOCK / this.context.sampleRate < this.startAt || (this.ended && t0 >= this.stopAt);
  }
}

const TABLE = 4096;
const tables = new Map<string, Float32Array>();
const series = (type: "square" | "sawtooth", n: number) => {
  const t = new Float32Array(TABLE + 1);
  for (let h = 1; h <= n; h++) {
    const b = type === "square" ? (h % 2 ? 4 / (h * Math.PI) : 0) : ((h % 2 ? 2 : -2) / (h * Math.PI));
    if (b) for (let k = 0; k <= TABLE; k++) t[k] += b * Math.sin((2 * Math.PI * h * k) / TABLE);
  }
  return t;
};
const scales = new Map<string, number>();
// Chrome builds saw and square from harmonics below Nyquist and scales every range by the peak of the full 2048 harmonic table.
function wave(type: "square" | "sawtooth", f: number, sr: number) {
  const n = Math.max(1, Math.min(2048, Math.floor(sr / 2 / Math.max(f, 1))));
  const band = Math.max(1, Math.floor(2 ** (Math.floor(Math.log2(n) * 3) / 3)));
  const key = `${type}:${band}`;
  let t = tables.get(key);
  if (!t) {
    if (!scales.has(type)) scales.set(type, 1 / Math.max(...series(type, 2048).map(Math.abs)));
    t = series(type, band).map((v) => v * scales.get(type)!);
    tables.set(key, t);
  }
  return t;
}

class Oscillator extends Source {
  type: OscillatorType = "sine";
  frequency: Param;
  detune: Param;
  private phase = 0;
  private f = new Float32Array(BLOCK);
  private d = new Float32Array(BLOCK);
  constructor(c: Context) {
    super(c);
    this.frequency = new Param(440, c);
    this.detune = new Param(0, c);
  }
  setPeriodicWave() {}
  protected process() {
    const { currentTime: t0, sampleRate: sr } = this.context;
    if (this.idle(t0)) return SILENT;
    const out = new Float32Array(BLOCK);
    this.frequency.block(t0, sr, this.f);
    this.detune.block(t0, sr, this.d);
    const table = this.type === "square" || this.type === "sawtooth" ? wave(this.type, Math.abs(this.f[0] * 2 ** (this.d[0] / 1200)), sr) : null;
    for (let i = 0; i < BLOCK; i++) {
      const t = t0 + i / sr;
      if (!this.live(t)) continue;
      const p = this.phase;
      if (table) {
        const x = p * TABLE;
        const k = Math.floor(x);
        out[i] = table[k] + (table[k + 1] - table[k]) * (x - k);
      } else out[i] = this.type === "triangle" ? 1 - 4 * Math.abs(((p + 0.25) % 1) - 0.5) : Math.sin(2 * Math.PI * p);
      this.phase = (p + (this.f[i] * 2 ** (this.d[i] / 1200)) / sr) % 1;
      if (this.phase < 0) this.phase += 1;
    }
    return out;
  }
}

class BufferSource extends Source {
  buffer: Buffer | null = null;
  loop = false;
  playbackRate: Param;
  detune: Param;
  private pos = -1;
  private r = new Float32Array(BLOCK);
  constructor(c: Context) {
    super(c);
    this.playbackRate = new Param(1, c);
    this.detune = new Param(0, c);
  }
  protected process() {
    const b = this.buffer;
    const { currentTime: t0, sampleRate: sr } = this.context;
    if (!b || this.idle(t0)) return SILENT;
    const out = new Float32Array(BLOCK);
    this.playbackRate.block(t0, sr, this.r);
    const chans = Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c));
    for (let i = 0; i < BLOCK; i++) {
      const t = t0 + i / sr;
      if (!this.live(t)) continue;
      if (this.pos < 0) this.pos = this.offset * b.sampleRate;
      if (this.pos >= b.length) {
        if (!this.loop) continue;
        this.pos %= b.length;
      }
      const k = Math.floor(this.pos);
      const u = this.pos - k;
      let s = 0;
      for (const d of chans) s += d[k] * (1 - u) + (d[(k + 1) % b.length] ?? 0) * u;
      out[i] = s / chans.length;
      this.pos += (this.r[i] * b.sampleRate) / sr;
    }
    return out;
  }
}

class Biquad extends Node {
  type: BiquadFilterType = "lowpass";
  frequency: Param;
  Q: Param;
  gain: Param;
  detune: Param;
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;
  private f = new Float32Array(BLOCK);
  private q = new Float32Array(BLOCK);
  private g = new Float32Array(BLOCK);
  constructor(c: Context) {
    super(c);
    this.frequency = new Param(350, c);
    this.Q = new Param(1, c);
    this.gain = new Param(0, c);
    this.detune = new Param(0, c);
  }
  private coeffs(f0: number, q: number, gainDb: number) {
    const sr = this.context.sampleRate;
    const w = (2 * Math.PI * Math.min(Math.max(f0, 1), sr / 2 - 1)) / sr;
    const cos = Math.cos(w);
    const sin = Math.sin(w);
    const A = 10 ** (gainDb / 40);
    let b0 = 0, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;
    if (this.type === "lowpass" || this.type === "highpass") {
      const alpha = sin / (2 * 10 ** (q / 20));
      const lp = this.type === "lowpass";
      b0 = lp ? (1 - cos) / 2 : (1 + cos) / 2;
      b1 = lp ? 1 - cos : -(1 + cos);
      b2 = b0;
      a0 = 1 + alpha;
      a1 = -2 * cos;
      a2 = 1 - alpha;
    } else if (this.type === "bandpass" || this.type === "notch" || this.type === "allpass" || this.type === "peaking") {
      const alpha = sin / (2 * Math.max(q, 1e-4));
      if (this.type === "bandpass") [b0, b1, b2] = [alpha, 0, -alpha];
      else if (this.type === "notch") [b0, b1, b2] = [1, -2 * cos, 1];
      else if (this.type === "allpass") [b0, b1, b2] = [1 - alpha, -2 * cos, 1 + alpha];
      if (this.type === "peaking") {
        [b0, b1, b2] = [1 + alpha * A, -2 * cos, 1 - alpha * A];
        [a0, a1, a2] = [1 + alpha / A, -2 * cos, 1 - alpha / A];
      } else [a0, a1, a2] = [1 + alpha, -2 * cos, 1 - alpha];
    } else {
      const alpha = (sin / 2) * Math.SQRT2;
      const s = 2 * Math.sqrt(A) * alpha;
      if (this.type === "lowshelf") {
        [b0, b1, b2] = [A * (A + 1 - (A - 1) * cos + s), 2 * A * (A - 1 - (A + 1) * cos), A * (A + 1 - (A - 1) * cos - s)];
        [a0, a1, a2] = [A + 1 + (A - 1) * cos + s, -2 * (A - 1 + (A + 1) * cos), A + 1 + (A - 1) * cos - s];
      } else {
        [b0, b1, b2] = [A * (A + 1 + (A - 1) * cos + s), -2 * A * (A - 1 + (A + 1) * cos), A * (A + 1 + (A - 1) * cos - s)];
        [a0, a1, a2] = [A + 1 - (A - 1) * cos + s, 2 * (A - 1 - (A + 1) * cos), A + 1 - (A - 1) * cos - s];
      }
    }
    return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
  }
  protected process() {
    const m = this.mix();
    const { currentTime: t0, sampleRate: sr } = this.context;
    this.frequency.block(t0, sr, this.f);
    this.Q.block(t0, sr, this.q);
    this.gain.block(t0, sr, this.g);
    let c = this.coeffs(this.f[0], this.q[0], this.g[0]);
    for (let i = 0; i < BLOCK; i++) {
      if (i % 16 === 0 && i) c = this.coeffs(this.f[i], this.q[i], this.g[i]);
      const x = m[i];
      const y = c[0] * x + c[1] * this.x1 + c[2] * this.x2 - c[3] * this.y1 - c[4] * this.y2;
      this.x2 = this.x1;
      this.x1 = x;
      this.y2 = this.y1;
      this.y1 = Number.isFinite(y) ? y : 0;
      m[i] = this.y1;
    }
    return m;
  }
}

class Panner extends Node {
  pan: Param;
  constructor(c: Context) {
    super(c);
    this.pan = new Param(0, c);
  }
  protected process() {
    const m = this.mix();
    // Chrome splits a mono input across both channels at equal power, so per channel it carries half the power of an unpanned source.
    for (let i = 0; i < BLOCK; i++) m[i] *= Math.SQRT1_2;
    return m;
  }
}

class Compressor extends Node {
  threshold: Param;
  knee: Param;
  ratio: Param;
  attack: Param;
  release: Param;
  constructor(c: Context) {
    super(c);
    this.threshold = new Param(-24, c);
    this.knee = new Param(30, c);
    this.ratio = new Param(12, c);
    this.attack = new Param(0.003, c);
    this.release = new Param(0.25, c);
  }
}

class Delay extends Node {
  delayTime: Param;
  private line: Float32Array;
  private w = 0;
  constructor(c: Context, max = 1) {
    super(c);
    this.delayTime = new Param(0, c);
    this.line = new Float32Array(Math.ceil(max * c.sampleRate) + BLOCK);
  }
  protected process() {
    const m = this.mix();
    const sr = this.context.sampleRate;
    const n = this.line.length;
    const d = Math.round(this.delayTime.at(this.context.currentTime) * sr);
    for (let i = 0; i < BLOCK; i++) {
      this.line[this.w] = m[i];
      m[i] = this.line[(this.w - d + n) % n];
      this.w = (this.w + 1) % n;
    }
    return m;
  }
}

export class Context {
  static made: Context[] = [];
  readonly sampleRate: number;
  frame = 0;
  state: AudioContextState = "running";
  readonly sink: Node;
  readonly listener = {};
  constructor(o?: { sampleRate?: number }) {
    this.sampleRate = o?.sampleRate ?? 44100;
    this.sink = new Node(this);
    Context.made.push(this);
  }
  get destination() {
    return this.sink;
  }
  get currentTime() {
    return (this.frame * BLOCK) / this.sampleRate;
  }
  createGain() {
    return new Gain(this);
  }
  createOscillator() {
    return new Oscillator(this);
  }
  createBufferSource() {
    return new BufferSource(this);
  }
  createBiquadFilter() {
    return new Biquad(this);
  }
  createStereoPanner() {
    return new Panner(this);
  }
  createDynamicsCompressor() {
    return new Compressor(this);
  }
  createDelay(max?: number) {
    return new Delay(this, max);
  }
  createBuffer(ch: number, len: number, sr: number) {
    return new Buffer(ch, len, sr);
  }
  createPeriodicWave() {
    return {};
  }
  resume() {
    this.state = "running";
    return Promise.resolve();
  }
  suspend() {
    if (this.state === "running") this.state = "suspended";
    return Promise.resolve();
  }
  close() {
    this.state = "closed";
    return Promise.resolve();
  }
  addEventListener() {}
  removeEventListener() {}
  decodeAudioData(a: ArrayBuffer): Promise<Buffer> {
    const pcm = decoded.get(digest(a));
    if (!pcm) return Promise.reject(new Error("no decoded fixture for this file"));
    const b = new Buffer(1, pcm.data.length, pcm.sampleRate);
    b.copyToChannel(pcm.data, 0);
    return Promise.resolve(b);
  }
  step() {
    const s = this.state === "running" ? this.sink.pull() : new Float32Array(BLOCK);
    if (this.state === "running") this.frame++;
    return s;
  }
}

export const BLOCK_SECONDS = (r: number) => BLOCK / r;

const decoded = new Map<string, { sampleRate: number; data: Float32Array }>();

export function digest(a: ArrayBuffer) {
  let h = 2166136261;
  const b = new Uint8Array(a);
  for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 16777619) >>> 0;
  return `${b.length}:${h.toString(16)}`;
}

export function addDecoded(file: ArrayBuffer, sampleRate: number, data: Float32Array) {
  decoded.set(digest(file), { sampleRate, data });
}

export function renderAll(blocks: number, between: () => void) {
  const out = new Float32Array(blocks * BLOCK);
  for (let b = 0; b < blocks; b++) {
    for (const c of Context.made) {
      if (c.state === "closed") continue;
      const s = c.step();
      for (let i = 0; i < BLOCK; i++) out[b * BLOCK + i] += s[i];
    }
    between();
  }
  return out;
}

export function installOfflineAudio() {
  Context.made = [];
  const g = globalThis as unknown as Record<string, unknown>;
  g.AudioContext = Context;
  g.OfflineAudioContext = Context;
  g.AudioNode = Node;
  g.AudioDestinationNode = Node;
}
