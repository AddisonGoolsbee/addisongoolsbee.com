import { describe, expect, it } from "vitest";
import { stretch } from "../../src/engine/sound/stretch";

const crossings = (x: Float32Array, from: number, to: number) => {
  let n = 0;
  for (let i = from + 1; i < to; i++) if (x[i - 1] < 0 && x[i] >= 0) n++;
  return n;
};

describe("time stretch", () => {
  it("makes a sound longer without lowering its pitch", () => {
    const sr = 44100;
    const x = Float32Array.from({ length: sr / 4 }, (_, i) => Math.sin((2 * Math.PI * 220 * i) / sr));
    const y = stretch(x, 3.4);
    expect(y.length).toBe(Math.round(x.length * 3.4));
    const hz = crossings(y, sr * 0.1, sr * 0.6) / 0.5;
    expect(hz).toBeGreaterThan(215);
    expect(hz).toBeLessThan(225);
    let peak = 0;
    for (let i = 2048; i < y.length - 2048; i++) peak = Math.max(peak, Math.abs(y[i]));
    expect(peak).toBeGreaterThan(0.9);
    expect(peak).toBeLessThan(1.1);
  });

  it("starts at the sound, so a stretched quiet lead in does not delay it", () => {
    const x = new Float32Array(8000);
    for (let i = 4000; i < 8000; i++) x[i] = Math.sin(i / 10);
    const y = stretch(x, 4);
    expect(Math.abs(y.length - (4000 + 128) * 4)).toBeLessThan(40);
    expect(y.slice(0, 2048).some((v) => Math.abs(v) > 0.3)).toBe(true);
  });
});
