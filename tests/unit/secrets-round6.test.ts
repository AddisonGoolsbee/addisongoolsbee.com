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

describe("the goose", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("honks with one slowed sound played at its own pitch, not a time stretched one", async () => {
    const made: Record<string, unknown>[] = [];
    vi.stubGlobal(
      "Audio",
      class {
        src: string;
        played = 0;
        constructor(s: string) {
          this.src = s;
          made.push(this as never);
        }
        play() {
          this.played++;
          return Promise.resolve();
        }
      },
    );
    const { honk, HONK } = await import("../../src/secrets/honk");
    honk();
    honk();
    expect(made).toHaveLength(1);
    expect(made[0]).toMatchObject({ src: HONK, preservesPitch: false, playbackRate: 0.2, played: 2 });
  });

  it("is turned by a property that composes with the slide, so no keyframes change name mid swap", () => {
    const css = src("index.css");
    expect(css).not.toMatch(/slideUpTurned|slideDownOutTurned/);
    const tw = readFileSync(resolve(__dirname, "../../tailwind.config.ts"), "utf8");
    const keyframes = tw.slice(tw.indexOf("slideUp:"), tw.indexOf("slideDown:")) + tw.slice(tw.indexOf("slideDownOut:"), tw.indexOf("popBlurb:"));
    expect(keyframes).not.toContain("transform");
    expect(keyframes).toContain("translate");
  });

  it("is clicked into the same honk, not a separate synth", () => {
    expect(src("secrets/honk.ts")).not.toMatch(/Oscillator|AudioContext/);
    expect(src("utils/handlers.ts")).not.toMatch(/playbackRate = 0\.2/);
  });
});

describe("the skein", async () => {
  vi.stubGlobal("Audio", class {});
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
  const { bellSpot } = await import("../../src/secrets/spots/Bell");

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
});

describe("the pocket's name", () => {
  it("lives in one constant", () => {
    expect(src("pocket/name.ts")).toMatch(/export const POCKET_NAME = "/);
    for (const f of ["pocket/Pocket.tsx", "pocket/ui/Panel.tsx", "worlds/lab/scene.ts"]) {
      expect(src(f), f).not.toMatch(/["'`>](Your|Close your|in your) pocket|<h2>Pocket<\/h2>/);
    }
  });
});
