import { readFileSync, writeFileSync } from "node:fs";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { addDecoded, installOfflineAudio } from "../support/offlineAudio";
import { capture, level, type Level } from "../support/loudness";
import type { Category, Entry } from "./loudness/kit";

const TARGET: Record<Category, number> = { tick: -40, typing: -34, feedback: -32, impact: -30, event: -26, music: -32 };
const TOLERANCE = 3;

let all: Entry[] = [];
const measured: (Entry & Level)[] = [];

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance", "requestAnimationFrame", "cancelAnimationFrame"] });
  installOfflineAudio();
  localStorage.clear();
  for (const name of ["clap", "kumquat", "gnocchi"]) {
    const file = readFileSync(`public/sounds/${name}.mp3`);
    const pcm = readFileSync(`tests/fixtures/sounds/${name}.f32`);
    addDecoded(new Uint8Array(file).buffer, 44100, new Float32Array(new Uint8Array(pcm).buffer));
  }
  vi.stubGlobal("fetch", (url: string) => Promise.resolve(new Response(readFileSync(`public${url}`))));
  const { unlockAudio } = await import("../../src/engine/audio/context");
  const { bindLayer } = await import("../../src/engine/sound");
  const { createLayer } = await import("../../src/engine/sound/layer");
  const ctx = unlockAudio();
  bindLayer(createLayer(ctx, ctx.ui));
  all = [...(await import("./loudness/site")).site, ...(await import("./loudness/samples")).samples, ...(await import("./loudness/arcade")).arcade, ...(await import("./loudness/worlds")).worlds];
  for (const e of all) {
    let stop: void | (() => void);
    const x = await capture(() => (stop = e.fire()), e.seconds ?? 3, () => stop?.());
    measured.push({ ...e, ...level(x) });
  }
  if (process.env.LOUDNESS_OUT) {
    const rows = measured.map((m) => `| ${m.id} | ${m.category} | ${m.lufs.toFixed(1)} | ${m.peak.toFixed(1)} | ${(m.lufs - TARGET[m.category]).toFixed(1)} |`);
    writeFileSync(process.env.LOUDNESS_OUT, ["| sound | category | LUFS-M max | peak dBFS | off target dB |", "|---|---|---|---|---|", ...rows].join("\n") + "\n");
  }
}, 120_000);

describe("loudness", () => {
  it("measures every sound", () => {
    expect(measured.length).toBe(all.length);
    for (const m of measured) expect(m.lufs, m.id).toBeGreaterThan(-80);
  });
});
