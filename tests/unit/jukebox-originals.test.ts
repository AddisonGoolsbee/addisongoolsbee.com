import { beforeAll, describe, expect, it } from "vitest";
import { capture, level, offlineSite } from "../support/loudness";
import type { Cue } from "../../src/features/jukebox/cues";

let ui: AudioNode;
let playCues: typeof import("../../src/features/jukebox/cues").playCues;

beforeAll(async () => {
  ui = (await offlineSite()).ui;
  playCues = (await import("../../src/features/jukebox/cues")).playCues;
});

const songs: [string, () => Promise<() => Cue[]>, number][] = [
  ["five-moons", async () => (await import("../../src/features/jukebox/originals/five-moons")).fiveMoonsCues, 40],
  ["saucer-lounge", async () => (await import("../../src/features/jukebox/originals/saucer-lounge")).saucerLoungeCues, 34],
  ["out-of-phase", async () => (await import("../../src/features/jukebox/originals/out-of-phase")).outOfPhaseCues, 22],
  ["soft-landing", async () => (await import("../../src/features/jukebox/originals/soft-landing")).softLandingCues, 22],
  ["two-satellites", async () => (await import("../../src/features/jukebox/originals/two-satellites")).twoSatellitesCues, 34],
  ["tin-parade", async () => (await import("../../src/features/jukebox/originals/tin-parade")).tinParadeCues, 46],
];

const MUSIC = -32;

describe.each(songs)("%s", (id, load, busy) => {
  let cues: Cue[];
  beforeAll(async () => {
    cues = (await load())();
  });

  it("is a finite song of 45 to 80 seconds", () => {
    const end = Math.max(...cues.map((c) => c.t + c.dur));
    expect(end).toBeGreaterThan(45);
    expect(end).toBeLessThan(80);
    expect(cues.length).toBeGreaterThan(100);
    for (const c of cues) {
      expect(Number.isFinite(c.t) && c.t >= 0).toBe(true);
      expect(c.dur).toBeGreaterThan(0);
      expect(c.dur).toBeLessThan(30);
    }
  });

  it("renders at the jukebox music level without clipping", async () => {
    const slice = cues.filter((c) => c.t >= busy && c.t < busy + 8).map((c) => ({ ...c, t: c.t - busy }));
    let stop = () => {};
    const x = await capture(() => void (stop = playCues(ui, slice).stop), 8, () => stop());
    const m = level(x);
    console.log(id, `lufs ${m.lufs.toFixed(1)} steady ${m.steady.toFixed(1)} peak ${m.peak.toFixed(1)}`);
    expect(Math.abs(m.lufs - MUSIC)).toBeLessThan(3);
    expect(m.peak).toBeLessThan(-3);
  }, 120_000);
});
