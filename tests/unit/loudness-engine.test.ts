// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from "vitest";
import { capture, level, offlineSite } from "../support/loudness";

let ctx: AudioContext & { ui: AudioNode };
let clockAtStart = 0;

beforeAll(async () => {
  ctx = (await offlineSite()) as unknown as AudioContext & { ui: AudioNode };
  clockAtStart = Date.now();
});

const tone = (pan: number | null, type: OscillatorType = "sine", f = 1000) =>
  capture(() => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    const g = ctx.createGain();
    g.gain.value = 0.1;
    o.connect(g);
    if (pan === null) g.connect(ctx.ui);
    else {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      g.connect(p).connect(ctx.ui);
    }
    o.start();
    o.stop(ctx.currentTime + 1);
  }, 1.2);

describe("the offline loudness engine", () => {
  it("starts its clock at the loudness seed, so seeded cues repeat run to run", () => {
    expect(clockAtStart).toBe(Number(process.env.LOUDNESS_SEED ?? 0));
  });

  it("reads a panned mono source 3 dB below the same source unpanned at any pan, as Chrome does", async () => {
    const flat = level(await tone(null)).lufs;
    for (const pan of [0, -1, 0.5]) expect(level(await tone(pan)).lufs - flat).toBeCloseTo(-3.01, 1);
  });

  it("band limits saw and square to the level Chrome plays them at", async () => {
    const chrome: [OscillatorType, number, number][] = [
      ["sawtooth", 220, -26.52],
      ["square", 220, -21.95],
      ["sawtooth", 1760, -23.97],
    ];
    for (const [type, f, lufs] of chrome) expect(level(await tone(null, type, f)).lufs).toBeCloseTo(lufs, 1);
  });

  it("starts a triangle in sine phase, so a sine and a triangle at one pitch add up as they do in Chrome", async () => {
    const pair = (types: OscillatorType[]) =>
      capture(() => {
        for (const type of types) {
          const o = ctx.createOscillator();
          o.type = type;
          o.frequency.value = 220;
          const g = ctx.createGain();
          g.gain.value = 0.1;
          o.connect(g).connect(ctx.ui);
          o.start();
          o.stop(ctx.currentTime + 1);
        }
      }, 1.2);
    expect(level(await pair(["sine", "triangle"])).lufs - level(await pair(["sine"])).lufs).toBeCloseTo(5.17, 1);
  });

  it("meters stereo as the mean of the channel powers", () => {
    const x = Float32Array.from({ length: 44100 }, (_, i) => 0.1 * Math.sin((2 * Math.PI * 1000 * i) / 44100));
    const silent = new Float32Array(x.length);
    expect(level([x, x]).lufs).toBeCloseTo(level(x).lufs, 5);
    expect(level([x, silent]).lufs - level([x, x]).lufs).toBeCloseTo(-3.01, 1);
  });
});
