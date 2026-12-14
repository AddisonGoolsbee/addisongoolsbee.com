import { quantumStart } from "../audio/oscillator";
import { placeSound, type XYZ } from "../audio";

export interface ToneOptions {
  dur?: number;
  type?: OscillatorType;
  gain?: number;
  to?: number;
  attack?: number;
  at?: number;
  from?: XYZ;
}

export interface NoiseOptions {
  dur?: number;
  gain?: number;
  freq?: number;
  to?: number;
  q?: number;
  at?: number;
  from?: XYZ;
}

export interface Drone {
  set(level: number, freq?: number): void;
  stop(): void;
}

let noiseBuffer: AudioBuffer | null = null;

function noiseOf(ctx: AudioContext) {
  if (noiseBuffer?.sampleRate === ctx.sampleRate) return noiseBuffer;
  noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return noiseBuffer;
}

export function createSynth(source: { readonly ctx: AudioContext | null }, volume = 0.5) {
  let out: GainNode | null = null;
  let muted = false;
  const drones = new Set<{ stop(): void }>();

  const bus = () => {
    const ctx = source.ctx;
    if (!ctx || ctx.state === "closed") return null;
    if (!out || out.context !== ctx) {
      out = ctx.createGain();
      out.gain.value = muted ? 0 : volume;
      out.connect(ctx.destination);
    }
    return out;
  };

  const envelope = (g: GainNode, peak: number, start: number, attack: number, dur: number) => {
    g.gain.value = 0;
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(peak, start + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  };

  return {
    tone(freq: number, o: ToneOptions = {}) {
      const near = bus();
      const b = near && placeSound(near, o.from);
      if (!b) return;
      const ctx = b.context as AudioContext;
      const t = ctx.currentTime + (o.at ?? 0);
      const dur = o.dur ?? 0.3;
      const osc = ctx.createOscillator();
      osc.type = o.type ?? "sine";
      osc.frequency.value = freq;
      osc.frequency.setValueAtTime(freq, t);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
      const g = ctx.createGain();
      envelope(g, o.gain ?? 0.2, t, o.attack ?? 0.005, dur);
      osc.connect(g).connect(b);
      osc.start(quantumStart(ctx, t));
      osc.stop(t + dur + 0.05);
    },
    noise(o: NoiseOptions = {}) {
      const near = bus();
      const b = near && placeSound(near, o.from);
      if (!b) return;
      const ctx = b.context as AudioContext;
      const t = ctx.currentTime + (o.at ?? 0);
      const dur = o.dur ?? 0.2;
      const src = ctx.createBufferSource();
      src.buffer = noiseOf(ctx);
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.setValueAtTime(o.freq ?? 1200, t);
      if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + dur);
      f.Q.value = o.q ?? 1;
      const g = ctx.createGain();
      envelope(g, o.gain ?? 0.2, t, 0.008, dur);
      src.connect(f).connect(g).connect(b);
      src.start(t, Math.random());
      src.stop(t + dur + 0.05);
    },
    drone(freq: number, type: OscillatorType | "noise" = "sine", q = 1): Drone {
      let node: { osc: AudioScheduledSourceNode; g: GainNode; f: AudioParam } | null = null;
      const make = () => {
        const b = bus();
        if (!b) return null;
        const ctx = b.context as AudioContext;
        const g = ctx.createGain();
        g.gain.value = 0;
        if (type === "noise") {
          const src = ctx.createBufferSource();
          src.buffer = noiseOf(ctx);
          src.loop = true;
          const f = ctx.createBiquadFilter();
          f.type = "bandpass";
          f.frequency.value = freq;
          f.Q.value = q;
          src.connect(f).connect(g).connect(b);
          src.start();
          return { osc: src, g, f: f.frequency };
        }
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.value = freq;
        osc.connect(g).connect(b);
        osc.start();
        return { osc, g, f: osc.frequency };
      };
      const d = {
        set(level: number, f?: number) {
          if (!node || node.g.context !== source.ctx) node = level > 0.001 ? make() : null;
          if (!node) return;
          const now = node.g.context.currentTime;
          node.g.gain.setTargetAtTime(level, now, 0.06);
          if (f) node.f.setTargetAtTime(f, now, 0.08);
        },
        stop() {
          if (node) {
            const { osc, g } = node;
            const now = g.context.currentTime;
            g.gain.setTargetAtTime(0, now, 0.02);
            osc.stop(now + 0.12);
            osc.onended = () => g.disconnect();
          }
          node = null;
          drones.delete(d);
        },
      };
      drones.add(d);
      return d;
    },
    setMuted(m: boolean) {
      muted = m;
      if (out) out.gain.setTargetAtTime(m ? 0 : volume, out.context.currentTime, 0.05);
    },
    dispose() {
      [...drones].forEach((d) => d.stop());
      const o = out;
      o?.gain.setTargetAtTime(0, o.context.currentTime, 0.02);
      setTimeout(() => o?.disconnect(), 150);
      out = null;
    },
  };
}

export type Synth = ReturnType<typeof createSynth>;
