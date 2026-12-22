// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Scheduler } from "../../src/engine/sound/scheduler";
import { hz } from "../../src/engine/sound/scale";
import { CUES } from "../../src/engine/sound/cues";
import { RECORDINGS } from "../../src/engine/sound/recordings";
import { voices } from "../../src/engine/sound/voices";
import { FakeContext, installFakeAudio } from "../support/fakeAudio";

describe("scheduler", () => {
  it("spaces repeats of one sound and caps how many of it ring at once", () => {
    const s = new Scheduler();
    expect(s.admit("tap", 0, 0.5, { gap: 0.05, max: 2 })).not.toBeNull();
    expect(s.admit("tap", 0.02, 0.5, { gap: 0.05, max: 2 })).toBeNull();
    expect(s.admit("tap", 0.06, 0.5, { gap: 0.05, max: 2 })).not.toBeNull();
    expect(s.admit("tap", 0.12, 0.5, { gap: 0.05, max: 2 })).toBeNull();
    expect(s.admit("tap", 0.6, 0.5, { gap: 0.05, max: 2 })).not.toBeNull();
  });

  it("caps total voices and lets an important sound steal the oldest quiet one", () => {
    const s = new Scheduler(3);
    const stops = [vi.fn(), vi.fn(), vi.fn()];
    stops.forEach((stop, i) => expect(s.admit(`v${i}`, i * 0.01, 1, {}, stop)).not.toBeNull());
    expect(s.admit("extra", 0.05, 1)).toBeNull();
    expect(s.active(0.05)).toBe(3);
    expect(s.admit("find", 0.05, 1, { priority: 2 })).not.toBeNull();
    expect(stops[0]).toHaveBeenCalledOnce();
    expect(stops[1]).not.toHaveBeenCalled();
    expect(s.active(0.05)).toBe(3);
    expect(s.admit("later", 2, 1)).not.toBeNull();
  });

  it("lets a renewing sound at its cap replace its oldest copy, so a fourth honk still sounds", () => {
    const s = new Scheduler();
    const stopped: number[] = [];
    for (let i = 0; i < 3; i++) expect(s.admit("honk", i * 0.5, 3.5, { max: 3, renew: true }, () => stopped.push(i))).not.toBeNull();
    expect(s.admit("honk", 1.6, 3.5, { max: 3, renew: true })).not.toBeNull();
    expect(stopped).toEqual([0]);
  });

  it("frees a slot when a voice ends", () => {
    const s = new Scheduler(1);
    const v = s.admit("a", 0, 1)!;
    v.end = 0.2;
    expect(s.admit("b", 0.1, 1)).toBeNull();
    expect(s.admit("b", 0.25, 1)).not.toBeNull();
  });
});

describe("scale", () => {
  it("tunes every voice to C major pentatonic", () => {
    expect(hz(0)).toBeCloseTo(261.63, 1);
    expect(hz(3)).toBeCloseTo(392, 0);
    expect(hz(5)).toBeCloseTo(523.25, 1);
    expect(hz(-1)).toBeCloseTo(220, 0);
  });
});

describe("cues", () => {
  it("every cue builds and stays quiet, the high five explosion alone loud", () => {
    const ctx = new FakeContext() as unknown as AudioContext;
    const peaks: number[] = [];
    const out = ctx.createGain();
    const v = voices(ctx, out);
    const spy = new Proxy(v, {
      get(target, key) {
        const fn = target[key as keyof typeof target];
        if (typeof fn !== "function") return fn;
        return (...args: number[]) => {
          const gain = key === "air" || key === "glide" ? args[3] : key === "noise" ? args[4] : args[2];
          peaks.push(gain);
          return (fn as (...a: number[]) => number).apply(target, args);
        };
      },
    });
    let n = 0;
    for (const [id, cue] of Object.entries(CUES)) {
      peaks.length = 0;
      const end = cue.play(spy, 1, { speed: 4000, value: 3 }, () => 0.5);
      expect(end, id).toBeGreaterThan(1);
      expect(end, id).toBeLessThan(3);
      expect(Math.max(...peaks), id).toBeLessThanOrEqual(0.16);
      n++;
    }
    expect(n).toBeGreaterThan(30);
  });
});

describe("sound layer", () => {
  beforeEach(() => {
    installFakeAudio();
    localStorage.clear();
    vi.resetModules();
  });

  const load = async () => {
    const index = await import("../../src/engine/sound");
    const context = await import("../../src/engine/audio/context");
    const { createLayer } = await import("../../src/engine/sound/layer");
    return { ...index, ...context, createLayer };
  };

  it("drops every sound before the first gesture", async () => {
    const s = await load();
    s.sfx("ui.press");
    s.sfx("pocket.find");
    expect(FakeContext.made).toHaveLength(0);
    expect(s.probe!.fired).toEqual([]);
  });

  it("holds sounds asked for while the layer loads, then plays them", async () => {
    const s = await load();
    s.unlockAudio();
    s.sfx("ui.press");
    expect(s.probe!.fired).toEqual([]);
    const ctx = s.siteAudio()!;
    s.bindLayer(s.createLayer(ctx, ctx.ui));
    expect(s.probe!.fired).toEqual(["ui.press"]);
  });

  it("plays nothing while muted", async () => {
    const s = await load();
    s.unlockAudio();
    const ctx = s.siteAudio()!;
    s.bindLayer(s.createLayer(ctx, ctx.ui));
    s.setMuted(true);
    s.sfx("ui.press");
    s.sfx("type.right");
    expect(s.probe!.fired).toEqual([]);
    s.setMuted(false);
    s.sfx("ui.press");
    expect(s.probe!.fired).toEqual(["ui.press"]);
  });

  it("caps a burst of different sounds at the polyphony limit", async () => {
    const s = await load();
    s.unlockAudio();
    const ctx = s.siteAudio()!;
    s.bindLayer(s.createLayer(ctx, ctx.ui));
    const quiet = Object.entries(CUES).filter(([, c]) => !c.rule?.priority).map(([id]) => id);
    expect(quiet.length).toBeGreaterThan(12);
    for (const id of quiet) s.sfx(id, { speed: 1000 });
    expect(s.probe!.fired.length).toBe(10);
    s.sfx("pocket.find");
    expect(s.probe!.fired.at(-1)).toBe("pocket.find");
  });

  it("names an unknown cue loudly", async () => {
    const s = await load();
    s.unlockAudio();
    const ctx = s.siteAudio()!;
    s.bindLayer(s.createLayer(ctx, ctx.ui));
    expect(() => s.sfx("nope.nope")).toThrow(/nope\.nope/);
  });
  it("plays a recorded cue from one fetch, warmed before any gesture and reused", async () => {
    const fetched: string[] = [];
    vi.stubGlobal("fetch", (url: string) => (fetched.push(url), Promise.resolve(new Response(new ArrayBuffer(8)))));
    vi.stubGlobal(
      "OfflineAudioContext",
      class {
        decodeAudioData = () => Promise.resolve({ duration: 0.3 });
      },
    );
    const s = await load();
    s.warm("plant.bloop");
    expect(fetched).toEqual([RECORDINGS["plant.bloop"].url]);
    s.unlockAudio();
    const ctx = s.siteAudio()!;
    s.bindLayer(s.createLayer(ctx, ctx.ui));
    s.sfx("plant.bloop", { value: 2 });
    await vi.waitFor(() => expect(s.probe!.fired).toEqual(["plant.bloop"]));
    (ctx as unknown as { currentTime: number }).currentTime += 1;
    s.sfx("plant.bloop");
    await vi.waitFor(() => expect(s.probe!.fired).toEqual(["plant.bloop", "plant.bloop"]));
    expect(fetched).toEqual([RECORDINGS["plant.bloop"].url]);
    expect(() => s.warm("ui.press")).toThrow(/ui\.press/);
    vi.unstubAllGlobals();
  });

  it("gives every cue one source, a recording or a synth recipe", () => {
    expect(Object.keys(RECORDINGS).filter((id) => id in CUES)).toEqual([]);
  });
});
