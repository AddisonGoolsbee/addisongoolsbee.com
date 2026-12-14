import { quantumStart } from "../../../../engine/audio/oscillator";
import { play } from "../../../../engine/sound";
import type { Event } from "./sim";

type Wave = OscillatorType;

function tone(ctx: AudioContext, out: AudioNode, at: number, f0: number, f1: number, gain: number, dur: number, type: Wave = "triangle") {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = f0;
  o.frequency.setValueAtTime(f0, at);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + dur);
  g.gain.value = 0;
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(gain, at + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(out);
  o.start(quantumStart(ctx, at));
  o.stop(at + dur + 0.02);
  return at + dur;
}

let noise: AudioBuffer | null = null;

function hiss(ctx: AudioContext, out: AudioNode, at: number, gain: number, dur: number, from: number, to: number) {
  if (!noise || noise.sampleRate !== ctx.sampleRate) {
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    let s = 9;
    for (let i = 0; i < d.length; i++) {
      s = (s * 16807) % 2147483647;
      d[i] = (s / 2147483647) * 2 - 1;
    }
  }
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.Q.value = 0.8;
  bp.frequency.setValueAtTime(from, at);
  bp.frequency.exponentialRampToValueAtTime(to, at + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(bp).connect(g).connect(out);
  src.start(at);
  src.stop(at + dur + 0.02);
  return at + dur;
}

const NOTE = (n: number) => 440 * Math.pow(2, n / 12);

export function voice(e: Event) {
  switch (e.kind) {
    case "shot":
      return play("tidewarden.shot", (c, o, t) => tone(c, o, t, 1800, 900, 0.012, 0.04, "square"), 16);
    case "hurt":
      return play("tidewarden.hurt", (c, o, t) => tone(c, o, t, 520, 380, 0.03, 0.05), 23);
    case "kill":
      return play("tidewarden.kill", (c, o, t) => {
        const f = NOTE(3 + Math.min(12, (e.mult - 1) * 2));
        hiss(c, o, t, 0.035, 0.12, 2600, 600);
        return tone(c, o, t, f * 1.5, f, e.foe === "warden" ? 0.09 : 0.045, e.foe === "warden" ? 0.6 : 0.14);
      }, e.foe === "warden" ? 10 : 17);
    case "hit":
      return play("tidewarden.hit", (c, o, t) => {
        hiss(c, o, t, 0.09, 0.35, 1200, 120);
        return tone(c, o, t, 180, 50, 0.11, 0.35, "sawtooth");
      }, 7);
    case "pickup":
      return play("tidewarden.pickup", (c, o, t) => {
        const base = e.drop === "hull" ? 0 : e.drop === "power" ? 4 : 7;
        tone(c, o, t, NOTE(base + 12), NOTE(base + 12), 0.05, 0.1, "sine");
        return tone(c, o, t + 0.07, NOTE(base + 19), NOTE(base + 19), 0.05, 0.2, "sine");
      }, 8);
    case "drop":
      return play("tidewarden.drop", (c, o, t) => tone(c, o, t, NOTE(24), NOTE(24), 0.02, 0.25, "sine"), 16);
    case "fade":
      return play("tidewarden.fade", (c, o, t) => tone(c, o, t, NOTE(12), NOTE(5), 0.015, 0.2, "sine"), 13);
    case "bomb":
      return play("tidewarden.bomb", (c, o, t) => {
        hiss(c, o, t, 0.12, 0.7, 300, 3000);
        return tone(c, o, t, 90, 40, 0.14, 0.7, "sine");
      }, 2);
    case "volley":
      return play("tidewarden.volley", (c, o, t) => tone(c, o, t, 300, 600, 0.018, 0.1, "square"), 12);
    case "mine":
      return play("tidewarden.mine", (c, o, t) => {
        tone(c, o, t, NOTE(15), NOTE(15), 0.035, 0.07, "square");
        return tone(c, o, t + 0.16, NOTE(15), NOTE(15), 0.035, 0.07, "square");
      }, 12);
    case "boom":
      return play("tidewarden.boom", (c, o, t) => {
        hiss(c, o, t, 0.08, 0.4, 900, 100);
        return tone(c, o, t, 120, 40, 0.09, 0.4, "sine");
      }, 7);
    case "phase":
      if (e.phase === 0) return;
      return play("tidewarden.phase", (c, o, t) => {
        let end = t;
        [0, 4, 7, 12].forEach((n, i) => (end = tone(c, o, t + i * 0.08, NOTE(n), NOTE(n), 0.04, 0.3, "triangle")));
        return end;
      }, 14);
    case "combo":
      return play("tidewarden.combo", (c, o, t) => tone(c, o, t, NOTE(12 + e.mult), NOTE(19 + e.mult), 0.035, 0.15, "triangle"), 17);
    case "shard":
      return play("tidewarden.shard", (c, o, t) => tone(c, o, t, NOTE(19 + Math.min(10, e.mult)), NOTE(24 + Math.min(10, e.mult)), 0.025, 0.06, "sine"), 12);
    case "beacon":
      return play("tidewarden.beacon", (c, o, t) => {
        tone(c, o, t, NOTE(7), NOTE(7), 0.035, 0.25, "sine");
        return tone(c, o, t + 0.18, NOTE(14), NOTE(14), 0.03, 0.35, "sine");
      }, 11);
    case "lit":
      return play("tidewarden.lit", (c, o, t) => {
        hiss(c, o, t, 0.08, 0.6, 400, 4000);
        let end = t;
        [0, 7, 12, 16, 19].forEach((n, i) => (end = tone(c, o, t + i * 0.06, NOTE(n), NOTE(n), 0.05, 0.4, "triangle")));
        return end;
      }, 9);
    case "dim":
      return play("tidewarden.dim", (c, o, t) => tone(c, o, t, NOTE(7), NOTE(-5), 0.035, 0.5, "triangle"), 13);
    case "formation":
      return play("tidewarden.formation", (c, o, t) => {
        tone(c, o, t, 110, 110, 0.06, 0.25, "sawtooth");
        return tone(c, o, t + 0.28, 98, 98, 0.06, 0.35, "sawtooth");
      }, 8);
    case "chip":
      return play("tidewarden.chip", (c, o, t) => hiss(c, o, t, 0.02, 0.05, 3000, 1500), 23);
    case "over":
      return play("tidewarden.over", (c, o, t) => {
        let end = t;
        [7, 3, 0, -5].forEach((n, i) => (end = tone(c, o, t + i * 0.16, NOTE(n), NOTE(n - 1), 0.05, 0.35, "triangle")));
        return end;
      }, 13);
  }
}
