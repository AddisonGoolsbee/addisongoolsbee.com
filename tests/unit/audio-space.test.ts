// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FAR, NEAR, hear } from "../../src/engine/audio/space";
import { FakeContext, FakeNode, installFakeAudio } from "../support/fakeAudio";

const ear = { pos: { x: 0, y: 0, z: 0 }, right: { x: 1, y: 0, z: 0 } };
const at = (x: number, z = 0) => ({ x, y: 0, z });

beforeEach(() => installFakeAudio());

describe("world sound in space", () => {
  it("falls off with distance and is gone past the far edge", () => {
    expect(hear(ear, at(0, -NEAR)).gain).toBeCloseTo(1);
    const gains = [NEAR, 4, 8, 16, 30, FAR - 1].map((d) => hear(ear, at(0, -d)).gain);
    gains.slice(1).forEach((g, i) => expect(g).toBeLessThan(gains[i]));
    expect(hear(ear, at(0, -4)).gain).toBeLessThan(0.55);
    expect(hear(ear, at(0, -20)).gain).toBeLessThan(0.1);
    expect(hear(ear, at(0, -FAR)).gain).toBe(0);
  });

  it("pans to the side the sound is on", () => {
    expect(hear(ear, at(10)).pan).toBeGreaterThan(0.5);
    expect(hear(ear, at(-10)).pan).toBeLessThan(-0.5);
    expect(Math.abs(hear(ear, at(0, -10)).pan)).toBeLessThan(1e-9);
    expect(Math.abs(hear(ear, at(0.01)).pan)).toBeLessThan(0.01);
  });

  it("routes a placed world sound through its distance, and skips one too far to hear", async () => {
    vi.resetModules();
    const { createWorldAudio } = await import("../../src/engine/audio");
    const { unlockAudio } = await import("../../src/engine/audio/context");
    unlockAudio();
    const audio = createWorldAudio();
    const ctx = audio.ctx!;
    const into = ctx.createGain();
    expect(audio.place(into, at(30))).toBe(into);
    audio.listen(() => ear);
    expect(audio.place(into)).toBe(into);
    const near = audio.place(into, at(6)) as unknown as FakeNode;
    expect(near.gain.value).toBeCloseTo(hear(ear, at(6)).gain);
    expect(((near.outputs[0] as FakeNode).pan.value)).toBeGreaterThan(0.5);
    expect((near.outputs[0] as FakeNode).outputs).toContain(into);
    expect(audio.place(into, at(FAR + 5))).toBeNull();
    expect(FakeContext.made).toHaveLength(1);
    audio.dispose();
  });
});
