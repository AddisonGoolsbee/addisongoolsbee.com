import { readdirSync, readFileSync } from "node:fs";
import { vi } from "vitest";
import { addDecoded, BLOCK_SECONDS, installOfflineAudio, renderAll } from "./offlineAudio";
import { integrated, kWeight, level, type Level } from "./meter";

export { integrated, kWeight, level, type Level };

const RATE = 44100;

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
  let s = 7 + Number(process.env.LOUDNESS_SEED ?? 0);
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
  vi.setSystemTime(Number(process.env.LOUDNESS_SEED ?? 0));
  installOfflineAudio();
  localStorage.clear();
  const fixtures = readdirSync("tests/fixtures/sounds", { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".f32"));
  for (const name of fixtures.map((f) => f.slice(0, -4))) {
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
