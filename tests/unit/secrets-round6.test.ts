// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PORTRAIT_ASPECT, SANDWICH_LIFT, sandwichFit } from "../../src/utils/sandwichFit";

const src = (p: string) => readFileSync(resolve(__dirname, "../../src", p), "utf8");

describe("sandwich size", () => {
  const portraitArea = (w: number, h: number) => {
    const ph = Math.min(h, w / PORTRAIT_ASPECT);
    return ph * ph * PORTRAIT_ASPECT;
  };

  it("covers about the same area the portrait does and keeps its shape", () => {
    for (const [w, h, ar] of [
      [1067, 720, 1.7],
      [2133, 972, 1.9],
      [1067, 720, 1.25],
    ]) {
      const f = sandwichFit(w, h, ar);
      expect(f.width / f.height).toBeCloseTo(ar, 5);
      expect((f.width * f.height) / portraitArea(w, h)).toBeGreaterThan(0.75);
      expect((f.width * f.height) / portraitArea(w, h)).toBeLessThanOrEqual(1.0001);
    }
  });

  it("floats above the bottom edge and never leaves its frame", () => {
    for (const [w, h, ar] of [
      [271, 760, 1.94],
      [1067, 720, 1.23],
      [325, 400, 1.7],
    ]) {
      const f = sandwichFit(w, h, ar);
      expect(f.lift).toBeCloseTo(h * SANDWICH_LIFT);
      expect(f.width).toBeLessThanOrEqual(w + 1e-6);
      expect(f.height + f.lift).toBeLessThanOrEqual(h + 1e-6);
    }
  });
});

const sound = vi.hoisted(() => ({ sample: vi.fn(), play: vi.fn() }));
vi.mock("../../src/engine/sound", () => sound);
const site = vi.hoisted(() => ({ ctx: null as unknown }));
vi.mock("../../src/engine/audio/context", () => ({ siteAudio: () => site.ctx, muted: () => false }));

describe("the goose", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    sound.sample.mockClear();
  });

  it("honks through the site sound layer, a little above the recording's pitch and stretched long without dropping it", async () => {
    const { honk, HONK } = await import("../../src/secrets/honk");
    honk();
    honk();
    expect(sound.sample).toHaveBeenCalledTimes(2);
    const o = sound.sample.mock.lastCall![1];
    expect(sound.sample.mock.lastCall![0]).toBe(HONK);
    expect(o.rate).toBeGreaterThanOrEqual(1);
    expect(o.stretch / o.rate).toBeGreaterThan(2.5);
  });

  it("leaves no sound of his own outside the site layer", () => {
    for (const f of ["secrets/honk.ts", "secrets/spots/skein.ts", "secrets/spots/Gnome.tsx", "secrets/spots/Bell.tsx", "secrets/tune.ts", "utils/handlers.ts"]) {
      expect(src(f), f).not.toMatch(/new Audio\b|new AudioContext|preservesPitch/);
    }
  });

  it("is turned by a property that composes with the slide, so no keyframes change name mid swap", () => {
    const css = src("index.css");
    expect(css).not.toMatch(/slideUpTurned|slideDownOutTurned/);
    const tw = readFileSync(resolve(__dirname, "../../tailwind.config.ts"), "utf8");
    const keyframes = tw.slice(tw.indexOf("slideUp:"), tw.indexOf("slideDown:")) + tw.slice(tw.indexOf("slideDownOut:"), tw.indexOf("popBlurb:"));
    expect(keyframes).not.toContain("transform");
    expect(keyframes).toContain("translate");
  });

});

describe("the skein", async () => {
  const { flockSize, slot } = await import("../../src/secrets/spots/skein");

  it("doubles every flight and stops at sixty five", () => {
    expect([0, 1, 2, 3, 4, 5, 9].map(flockSize)).toEqual([5, 9, 17, 33, 65, 65, 65]);
  });

  it("flies in a V that opens backwards, alternating sides", () => {
    expect(slot(0, 10)).toEqual({ back: 0, across: 0 });
    const [a, b, c] = [1, 2, 3].map((i) => slot(i, 10));
    expect(a.back).toBe(b.back);
    expect(Math.sign(a.across)).toBe(-Math.sign(b.across));
    expect(c.back).toBeGreaterThan(a.back);
    expect(Math.abs(c.across)).toBeGreaterThan(Math.abs(a.across));
  });
});

describe("the bell behind the card", async () => {
  const { bellSpot, knock } = await import("../../src/secrets/spots/Bell");

  it("sits wholly inside the card at every size, so the card hides it", () => {
    for (const card of [
      { left: 530, top: 100, width: 686, height: 600 },
      { left: 724, top: 228, width: 864, height: 498 },
      { left: 24, top: 75, width: 342, height: 484 },
      { left: 10, top: 10, width: 200, height: 120 },
    ]) {
      const s = bellSpot(card);
      expect(s.x - s.size / 2).toBeGreaterThan(card.left);
      expect(s.x + s.size / 2).toBeLessThan(card.left + card.width);
      expect(s.y - s.size / 2).toBeGreaterThan(card.top);
      expect(s.y + s.size / 2).toBeLessThan(card.top + card.height);
    }
  });

  it("is knocked away from the moon and always hops up before it falls", () => {
    for (const [from, speed] of [[{ x: 0, y: 100 }, 400], [{ x: 200, y: 100 }, 3000], [{ x: 100, y: 300 }, 120]] as const) {
      const k = knock({ x: 100, y: 100 }, from, speed);
      expect(Math.sign(k.x || 0)).toBe(Math.sign(100 - from.x));
      expect(k.y).toBeLessThan(0);
      expect(Math.hypot(k.x, k.y)).toBeLessThan(14);
    }
    expect(Math.abs(knock({ x: 100, y: 100 }, { x: 0, y: 100 }, 3000).x)).toBeGreaterThan(Math.abs(knock({ x: 100, y: 100 }, { x: 0, y: 100 }, 200).x));
  });
});

describe("the gnome's tune", () => {
  it("loops while a gnome is out and stops the moment the last one leaves", async () => {
    vi.useFakeTimers();
    const stopped: number[] = [];
    let made = 0;
    const node = () => ({ gain: { value: 0 }, connect: () => undefined });
    const ctx = {
      decodeAudioData: async () => ({ duration: 1.2 }),
      createGain: node,
      createBufferSource: () => {
        const id = made++;
        return { ...node(), buffer: null, onended: null, start: () => undefined, stop: () => stopped.push(id) };
      },
    };
    site.ctx = ctx;
    vi.stubGlobal("fetch", async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }));
    sound.play.mockImplementation((_id: string, build: (c: unknown, out: unknown, t: number) => number) => build(ctx, node(), 0));
    const { startTune, stopTune } = await import("../../src/secrets/tune");
    startTune("gnome");
    startTune("persona");
    await vi.advanceTimersByTimeAsync(1000);
    expect(sound.play).toHaveBeenCalledTimes(1);
    stopTune("persona");
    await vi.advanceTimersByTimeAsync(10_000);
    expect(sound.play).toHaveBeenCalledTimes(2);
    expect(stopped).toEqual([]);
    stopTune("gnome");
    expect(stopped).toEqual([0, 1]);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(sound.play).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });
});

describe("the pocket's name", () => {
  it("lives in one constant", () => {
    expect(src("pocket/name.ts")).toMatch(/export const POCKET_NAME = "/);
    for (const f of ["pocket/Pocket.tsx", "pocket/ui/Panel.tsx", "worlds/lab/scene.ts"]) {
      expect(src(f), f).not.toMatch(/["'`>](Your|Close your|in your) pocket|<h2>Pocket<\/h2>/);
    }
  });
});
