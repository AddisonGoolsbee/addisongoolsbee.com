import { readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { RECORDINGS, recordingUrl } from "../../src/features/jukebox/recordings";

const BITRATES = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const RATES = [44100, 48000, 32000];

function mp3Seconds(data: Buffer) {
  let pos = data.subarray(0, 3).toString() === "ID3" ? 10 + ((data[6] << 21) | (data[7] << 14) | (data[8] << 7) | data[9]) : 0;
  let frames = 0;
  let rate = 0;
  let first = true;
  while (pos + 4 <= data.length && data[pos] === 0xff && (data[pos + 1] & 0xfe) === 0xfa) {
    rate = RATES[(data[pos + 2] >> 2) & 3];
    const size = Math.floor((144000 * BITRATES[data[pos + 2] >> 4]) / rate) + ((data[pos + 2] >> 1) & 1);
    if (!(first && /Xing|Info/.test(data.subarray(pos, pos + size).toString("latin1")))) frames++;
    first = false;
    pos += size;
  }
  return { seconds: (frames * 1152) / rate, rest: data.length - pos };
}

describe("jukebox piano recordings", () => {
  it("has the piano pieces, each once", () => {
    const ids = RECORDINGS.map((r) => r.id);
    expect(ids).toEqual(expect.arrayContaining(["clair-de-lune", "moonlight-sonata", "nocturne-op9-2", "gymnopedie-1", "prelude-in-c", "raindrop-prelude"]));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(RECORDINGS.map((r) => [r.id, r] as const))("%s ships as one mp3 whose length matches the table", (_, r) => {
    const path = `public${recordingUrl(r.id)}`;
    const data = readFileSync(path);
    expect(statSync(path).size).toBeLessThan(9e6);
    const { seconds, rest } = mp3Seconds(data);
    expect(rest === 0 || rest === 128).toBe(true);
    expect(Math.abs(seconds - r.seconds)).toBeLessThan(0.2);
    expect(Math.abs(r.db)).toBeLessThan(20);
  });
});
