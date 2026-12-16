// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from "vitest";
import { capture, offlineSite } from "../support/loudness";
import type { Refusal } from "../../src/worlds/station/airlock";
import { AFTER_DENY, AFTER_PRESSURE, StationSound, TRIM, type Cue } from "../../src/worlds/station/sound";

const RATE = 44100;
let setMuted: (m: boolean) => void;

beforeAll(async () => {
  await offlineSite();
  ({ setMuted } = await import("../../src/engine/audio/context"));
});

const render = (cues: Cue[]) => {
  let s: StationSound;
  return capture(
    () => {
      s = new StationSound();
      s.wake();
      for (const c of cues) s.play(c);
    },
    2,
    () => s.close(),
  );
};

const power = (x: Float32Array, from: number, to: number, [lo, hi]: readonly [number, number]) => {
  const a = Math.round(from * RATE);
  const b = Math.min(x.length, Math.round(to * RATE));
  let sum = 0;
  for (let f = lo; f < hi; f *= 1.06) {
    const w = (2 * Math.PI * f) / RATE;
    let re = 0;
    let im = 0;
    for (let i = a; i < b; i++) {
      re += x[i] * Math.cos(w * i);
      im += x[i] * Math.sin(w * i);
    }
    sum += re * re + im * im;
  }
  return sum;
};

const BANDS: Record<Refusal, readonly [number, number]> = { under: [90, 450], open: [450, 1100], over: [1500, 6000] };
const loudest = (x: Float32Array, from = 0, to = 2) =>
  (Object.keys(BANDS) as Refusal[]).reduce((best, k) => (power(x, from, to, BANDS[k]) > power(x, from, to, BANDS[best]) ? k : best), "under" as Refusal);

describe("the airlock refusal sounds", () => {
  it("has a station cue for every refusal note", () => {
    for (const r of ["over", "under", "open"] as Refusal[]) expect(TRIM[r as Cue]).toBeGreaterThan(0);
  });

  for (const r of ["over", "under", "open"] as const) {
    it(`${r} sounds in its own band, after the deny`, async () => {
      const x = await render([r]);
      expect(loudest(x)).toBe(r);
      let before = 0;
      for (let i = 0; i < Math.round((AFTER_DENY - 0.01) * RATE); i++) before = Math.max(before, Math.abs(x[i]));
      expect(before).toBe(0);
    });
  }

  for (const p of ["over", "under"] as const) {
    it(`${p} with the valve open plays both, the pressure first and then the flow`, async () => {
      const x = await render(["deny", p, "open"]);
      const flow = AFTER_DENY + AFTER_PRESSURE;
      expect(loudest(x, AFTER_DENY + 0.08, flow)).toBe(p);
      expect(loudest(x, flow + 0.03, flow + 0.5)).toBe("open");
      expect(power(x, AFTER_DENY, 2, BANDS[p])).toBeGreaterThan(0.5 * power((await render([p])), AFTER_DENY, 2, BANDS[p]));
    });
  }

  it("the flow alone does not wait for a pressure cue", async () => {
    const x = await render(["open"]);
    expect(loudest(x, AFTER_DENY, AFTER_DENY + 0.4)).toBe("open");
  });

  it("stays below clipping in every pair", async () => {
    for (const cues of [["deny", "over", "open"], ["deny", "under", "open"]] as Cue[][]) {
      const x = await render(cues);
      expect(Math.max(...x.map(Math.abs))).toBeLessThan(1);
    }
  });

  it("plays nothing when muted", async () => {
    setMuted(true);
    try {
      const x = await render(["deny", "over", "open"]);
      let peak = 0;
      for (let i = Math.round(0.2 * RATE); i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
      expect(peak).toBeLessThan(1e-4);
    } finally {
      setMuted(false);
    }
  });
});
