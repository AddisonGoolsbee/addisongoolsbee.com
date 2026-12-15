import { describe, expect, it } from "vitest";
import { leafAt, leavesAt } from "../../src/features/plant/model";
import { degree, leafStep, PLANT_SONG, PLANT_TUNE, SCALE, SEED_STEPS, SONG_GAP, songEar } from "../../src/features/plant/song";

const play = (notes: readonly number[], gap = 0.4, start = 0) => {
  const ear = songEar(PLANT_TUNE, SONG_GAP);
  return notes.map((n, i) => ear(n, start + i * gap));
};
const last = (xs: boolean[]) => xs[xs.length - 1];

describe("the plant's song", () => {
  it("is ten notes that the bottom four leaves can play, which a plant has by the time the jukebox opens", () => {
    expect(PLANT_SONG).toHaveLength(10);
    const needed = Math.max(...PLANT_SONG.map((n) => n.step)) + 1;
    expect(needed).toBe(4);
    expect(leavesAt(100)).toBeGreaterThanOrEqual(needed);
    expect(leafAt(needed)).toBeLessThanOrEqual(100);
    for (const n of PLANT_SONG) expect(leafStep(n.step + 1)).toBe(n.step);
  });

  it("climbs the scale up the stem and starts again every two octaves", () => {
    expect([1, 2, 3, 4, 5, 6, 10, 11].map(leafStep)).toEqual([0, 1, 2, 3, 4, 5, 9, 0]);
    expect(leafStep(6) % SCALE).toBe(leafStep(1));
  });
});

describe("hearing the song on the leaves", () => {
  it("hears the song played in order", () => {
    const heard = play(PLANT_TUNE);
    expect(last(heard)).toBe(true);
    expect(heard.slice(0, -1).every((x) => !x)).toBe(true);
  });

  it("starts over after a wrong note", () => {
    const wrong = [...PLANT_TUNE.slice(0, 5), 4, ...PLANT_TUNE.slice(5)];
    expect(play(wrong).some(Boolean)).toBe(false);
    expect(last(play([...wrong, ...PLANT_TUNE]))).toBe(true);
  });

  it("forgives a slow player who keeps to the order", () => {
    expect(last(play(PLANT_TUNE, SONG_GAP - 0.1))).toBe(true);
  });

  it("forgets a half played song after a long pause", () => {
    const ear = songEar(PLANT_TUNE, SONG_GAP);
    PLANT_TUNE.slice(0, 6).forEach((n, i) => ear(n, i));
    expect(PLANT_TUNE.slice(6).map((n, i) => ear(n, 5 + SONG_GAP + 1 + i)).some(Boolean)).toBe(false);
  });

  it("hears the song after any noodling before it", () => {
    expect(last(play([3, 3, 1, 0, 2, ...PLANT_TUNE]))).toBe(true);
  });

  it("counts the same notes an octave up", () => {
    const up = PLANT_SONG.map((n) => leafStep(n.step + 1 + SCALE) % SCALE);
    expect(last(play(up))).toBe(true);
  });

  it("needs the whole song again before it hears it a second time", () => {
    const ear = songEar(PLANT_TUNE, SONG_GAP);
    const once = [...PLANT_TUNE, ...PLANT_TUNE.slice(0, -1)].map((n, i) => ear(n, i * 0.3));
    expect(once.filter(Boolean)).toHaveLength(1);
    expect(ear(PLANT_TUNE[PLANT_TUNE.length - 1], once.length * 0.3)).toBe(true);
  });

  it("hears a seed leaf as a note the song never uses: it can't finish the song and breaks it only like leaf five does", () => {
    const five = degree(leafStep(5));
    expect(PLANT_TUNE).not.toContain(five);
    for (const step of SEED_STEPS) {
      const seed = degree(step);
      expect(step).toBeLessThan(leafStep(1));
      expect(seed).toBe(five);
      expect(last(play([...PLANT_TUNE.slice(0, -1), seed]))).toBe(false);
      expect(play([...PLANT_TUNE.slice(0, 4), seed, ...PLANT_TUNE.slice(4)])).toEqual(play([...PLANT_TUNE.slice(0, 4), five, ...PLANT_TUNE.slice(4)]));
      expect(last(play([seed, seed, ...PLANT_TUNE]))).toBe(true);
    }
  });
});
