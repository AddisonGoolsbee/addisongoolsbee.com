import { beforeAll, describe, expect, it } from "vitest";
import { capture, integrated, level, offlineSite } from "../support/loudness";
import type { Cue } from "../../src/features/jukebox/cues";

let ui: AudioNode;
let playCues: typeof import("../../src/features/jukebox/cues").playCues;

beforeAll(async () => {
  ui = (await offlineSite()).ui;
  playCues = (await import("../../src/features/jukebox/cues")).playCues;
});

// split across jukebox-originals-*.test.ts so the renders run in parallel
const songs: [string, () => Promise<() => Cue[]>][] = [
  ["five-moons", async () => (await import("../../src/features/jukebox/originals/five-moons")).fiveMoonsCues],
  ["saucer-lounge", async () => (await import("../../src/features/jukebox/originals/saucer-lounge")).saucerLoungeCues],
  ["out-of-phase", async () => (await import("../../src/features/jukebox/originals/out-of-phase")).outOfPhaseCues],
  ["soft-landing", async () => (await import("../../src/features/jukebox/originals/soft-landing")).softLandingCues],
  ["two-satellites", async () => (await import("../../src/features/jukebox/originals/two-satellites")).twoSatellitesCues],
  ["tin-parade", async () => (await import("../../src/features/jukebox/originals/tin-parade")).tinParadeCues],
  ["sprout", async () => (await import("../../src/features/jukebox/originals/sprout")).sproutCues],
  ["hothouse", async () => (await import("../../src/features/jukebox/originals/hothouse")).hothouseCues],
];

const SONG = -35;

export const checkSongs = (part: number, parts: number) =>
  describe.each(songs.filter((_, i) => i % parts === part))("%s", (id, load) => {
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

    it("renders the whole song at the jukebox song level without clipping", async () => {
      const end = Math.max(...cues.map((c) => c.t + c.dur));
      let stop = () => {};
      const x = await capture(() => void (stop = playCues(ui, cues).stop), end, () => stop());
      const lufs = integrated(x);
      const { peak } = level(x);
      console.log(id, `integrated ${lufs.toFixed(1)} peak ${peak.toFixed(1)}`);
      expect(Math.abs(lufs - SONG)).toBeLessThan(2.5);
      expect(peak).toBeLessThan(-3);
    }, 240_000);
  });
