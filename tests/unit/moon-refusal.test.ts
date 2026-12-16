// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from "vitest";
import { capture, kWeight, level, offlineSite } from "../support/loudness";

let moon: ReturnType<typeof import("../../src/worlds/moon/sound").createSound>;

beforeAll(async () => {
  await offlineSite();
  moon = (await import("../../src/worlds/moon/sound")).createSound();
});

const band = (x: Float32Array, from: number, to: number) => {
  const k = kWeight(x);
  let e = 0;
  for (let i = Math.round(from * 44100); i < Math.round(to * 44100); i++) e += k[i] * k[i];
  return 10 * Math.log10(e + 1e-12);
};

describe("the locked launch pad", () => {
  it("answers a jump with a buzz and a power down that a plain jump never makes", async () => {
    const jump = await capture(() => moon.jump(), 1.5);
    const refused = await capture(() => {
      moon.fizzle();
      moon.jump();
    }, 1.5);
    const end = level(jump).seconds;
    expect(level(refused).seconds - end).toBeGreaterThan(0.15);
    expect(band(refused, end - 0.2, 1) - band(jump, end - 0.2, 1)).toBeGreaterThan(20);
  });
});
