// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeContext, FakeNode, hidden, installFakeAudio } from "../support/fakeAudio";

const fresh = async () => {
  vi.resetModules();
  const audio = await import("../../src/engine/audio");
  const context = await import("../../src/engine/audio/context");
  const jug = await import("../../src/engine/props/jug/sound");
  return { ...audio, ...context, ...jug };
};

beforeEach(() => {
  installFakeAudio();
  localStorage.clear();
  hidden(false);
});
afterEach(() => hidden(false));

describe("shared audio", () => {
  it("opens one context on the first unlock for the whole site and keeps it when worlds leave", async () => {
    const a = await fresh();
    const moon = a.acquireAudio();
    expect(a.sharedAudio()).toBeNull();
    a.unlockAudio();
    a.unlockAudio();
    expect(FakeContext.made).toHaveLength(1);
    const ctx = a.sharedAudio()!;
    expect(ctx.destination).toBe(ctx.world);
    expect((ctx.world as unknown as FakeNode).outputs).toContain(ctx.master);
    expect((ctx.ui as unknown as FakeNode).outputs).toContain(ctx.master);
    moon();
    moon();
    expect(ctx.state).toBe("running");
    expect(a.sharedAudio()).toBe(ctx);
  });

  it("ducks only the world bus while held, so site sounds keep playing", async () => {
    const a = await fresh();
    a.unlockAudio();
    const ctx = a.sharedAudio()!;
    const world = ctx.world as unknown as FakeNode;
    const lab = a.createWorldAudio();
    lab.hold("mute", true);
    lab.hold("pause", true);
    expect(a.audioHeld()).toBe(true);
    expect(world.gain.target).toBe(0);
    expect(ctx.state).toBe("running");
    lab.hold("mute", false);
    expect(world.gain.target).toBe(0);
    lab.hold("pause", false);
    expect(world.gain.target).toBe(1);
    const one = a.holdAudio();
    one();
    one();
    expect(a.audioHeld()).toBe(false);
    lab.dispose();
  });

  it("gives worlds a fresh bus once the last one leaves, cutting anything they left playing", async () => {
    const a = await fresh();
    a.unlockAudio();
    const ctx = a.sharedAudio()!;
    const release = a.acquireAudio();
    const old = ctx.destination;
    release();
    expect(ctx.destination).not.toBe(old);
    expect((old as unknown as FakeNode).gain.target).toBe(0);
  });

  it("fades out and suspends while the tab is hidden", async () => {
    vi.useFakeTimers();
    const a = await fresh();
    a.unlockAudio();
    const ctx = a.sharedAudio()!;
    hidden(true);
    expect((ctx.master as unknown as FakeNode).gain.target).toBe(0);
    vi.advanceTimersByTime(200);
    expect(ctx.state).toBe("suspended");
    hidden(false);
    expect(ctx.state).toBe("running");
    expect((ctx.master as unknown as FakeNode).gain.target).toBe(1);
    vi.useRealTimers();
  });

  it("has one persisted mute that silences the master and every game that follows it", async () => {
    const a = await fresh();
    a.unlockAudio();
    const ctx = a.sharedAudio()!;
    const own = new FakeContext() as unknown as AudioContext;
    const follow = a.followMute(own) as unknown as FakeNode;
    a.setMuted(true);
    expect(localStorage.getItem(a.MUTE_KEY)).toBe("1");
    expect((ctx.master as unknown as FakeNode).gain.target).toBe(0);
    expect(follow.gain.target).toBe(0);
    const b = await fresh();
    expect(b.muted()).toBe(true);
    b.unlockAudio();
    expect((b.sharedAudio()!.master as unknown as FakeNode).gain.value).toBe(0);
    b.setMuted(false);
    expect(localStorage.getItem(b.MUTE_KEY)).toBe("0");
  });

  it("silences the jug prop while a world holds the audio", async () => {
    const a = await fresh();
    const here = { x: 0, y: 0, z: 0 };
    a.acquireSound();
    a.unlockAudio();
    const ctx = a.sharedAudio() as unknown as FakeContext;
    a.clunk(5, 0.5, here);
    const playing = ctx.nodes;
    expect(playing).toBeGreaterThan(0);
    const resume = a.holdAudio();
    a.clunk(5, 0.5, here);
    expect(ctx.nodes).toBe(playing);
    resume();
    a.clunk(5, 0.5, here);
    expect(ctx.nodes).toBeGreaterThan(playing);
    a.releaseSound();
  });
});
