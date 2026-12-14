import { readFileSync } from "node:fs";
import { vi } from "vitest";
import { addDecoded, BLOCK_SECONDS, installOfflineAudio, renderAll } from "./offlineAudio";

const RATE = 44100;

function biquad(x: Float32Array, b: number[], a: number[]) {
  const y = new Float64Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2;
    x2 = x1;
    x1 = x[i];
    y2 = y1;
    y1 = v;
    y[i] = v;
  }
  return y;
}

export function kWeight(x: Float32Array, fs = RATE) {
  let K = Math.tan((Math.PI * 1681.974450955533) / fs);
  let Q = 0.7071752369554196;
  const Vh = 10 ** (3.999843853973347 / 20);
  const Vb = Vh ** 0.4996667741545416;
  let a0 = 1 + K / Q + K * K;
  const shelf = biquad(x, [(Vh + (Vb * K) / Q + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q + K * K) / a0], [1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0]);
  K = Math.tan((Math.PI * 38.13547087602444) / fs);
  Q = 0.5003270373238773;
  a0 = 1 + K / Q + K * K;
  return biquad(Float32Array.from(shelf), [1, -2, 1], [1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0]);
}

export interface Level {
  lufs: number;
  peak: number;
  seconds: number;
}

export function level(x: Float32Array, fs = RATE): Level {
  const k = kWeight(x, fs);
  const win = Math.round(0.4 * fs);
  const hop = Math.round(0.01 * fs);
  const sq = new Float64Array(k.length + 1);
  for (let i = 0; i < k.length; i++) sq[i + 1] = sq[i] + k[i] * k[i];
  let best = 0;
  for (let s = -win + hop; s < k.length; s += hop) {
    const e = sq[Math.min(k.length, s + win)] - sq[Math.max(0, s)];
    best = Math.max(best, e / win);
  }
  let peak = 0;
  let last = 0;
  for (let i = 0; i < x.length; i++) {
    const a = Math.abs(x[i]);
    if (a > peak) peak = a;
    if (a > 1e-4) last = i;
  }
  return { lufs: best > 0 ? -0.691 + 10 * Math.log10(best) : -Infinity, peak: peak > 0 ? 20 * Math.log10(peak) : -Infinity, seconds: last / fs };
}

const flush = () => new Promise<void>((r) => setImmediate(r));

async function run(seconds: number, tick: () => void) {
  const chunk = Math.round(0.02 / BLOCK_SECONDS(RATE));
  const parts: Float32Array[] = [];
  for (let n = Math.ceil(seconds / BLOCK_SECONDS(RATE)); n > 0; n -= chunk) {
    parts.push(renderAll(Math.min(chunk, n), tick));
    await flush();
  }
  const out = new Float32Array(parts.reduce((a, p) => a + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

export async function capture(fire: () => void, seconds: number, stop?: () => void) {
  const block = BLOCK_SECONDS(RATE) * 1000;
  const tick = () => vi.advanceTimersByTime(block);
  const real = Math.random;
  let s = 7;
  Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  try {
    fire();
    await flush();
    const out = await run(seconds, tick);
    stop?.();
    await run(2, tick);
    return out;
  } finally {
    Math.random = real;
  }
}

export async function offlineSite() {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance", "requestAnimationFrame", "cancelAnimationFrame"] });
  installOfflineAudio();
  localStorage.clear();
  for (const name of ["clap", "kumquat", "gnocchi"]) {
    const file = readFileSync(`public/sounds/${name}.mp3`);
    const pcm = readFileSync(`tests/fixtures/sounds/${name}.f32`);
    addDecoded(new Uint8Array(file).buffer, RATE, new Float32Array(new Uint8Array(pcm).buffer));
  }
  vi.stubGlobal("fetch", (url: string) => Promise.resolve(new Response(readFileSync(`public${url}`))));
  const { unlockAudio } = await import("../../src/engine/audio/context");
  const { bindLayer } = await import("../../src/engine/sound");
  const { createLayer } = await import("../../src/engine/sound/layer");
  const ctx = unlockAudio();
  bindLayer(createLayer(ctx, ctx.ui));
  return ctx;
}
