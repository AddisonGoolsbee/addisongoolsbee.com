import { cents, hz, jitter, rng } from "../../engine/sound/scale";
import { voices } from "../../engine/sound/voices";
import type { Track } from "../jukebox/notes";

export const SCALE = 5;
const CYCLE = 2 * SCALE;
const EIGHTH = 60 / 72 / 2;
const TAIL = 1.4;
const LEVEL = 2.4;
export const SONG_GAP = 5;

export const leafStep = (k: number) => (((k - 1) % CYCLE) + CYCLE) % CYCLE;
export const degree = (step: number) => ((step % SCALE) + SCALE) % SCALE;
export const SEED_STEPS = [-1, -6] as const;

export const PLANT_SONG: readonly { at: number; step: number }[] = [
  { at: 0, step: 0 },
  { at: 1, step: 2 },
  { at: 2, step: 3 },
  { at: 4, step: 3 },
  { at: 6, step: 2 },
  { at: 7, step: 1 },
  { at: 8, step: 3 },
  { at: 10, step: 2 },
  { at: 11, step: 1 },
  { at: 12, step: 0 },
];

export const PLANT_TUNE = PLANT_SONG.map((n) => n.step % SCALE);

export function songEar(tune: readonly number[], gap: number) {
  let tail: number[] = [];
  let last = -Infinity;
  return (note: number, t: number) => {
    tail = t - last > gap ? [note] : [...tail, note].slice(-tune.length);
    last = t;
    const done = tail.length === tune.length && tail.every((n, i) => n === tune[i]);
    if (done) tail = [];
    return done;
  };
}

export const plantTrack: Track = async (out) => {
  const ctx = out.context;
  const g = ctx.createGain();
  g.gain.value = 10 ** (LEVEL / 20);
  g.connect(out);
  const v = voices(ctx, g);
  const r = rng();
  const start = ctx.currentTime + 0.08;
  const end = Math.max(
    ...PLANT_SONG.map((n) => {
      const t = start + n.at * EIGHTH + jitter(r, 0.02);
      const f = cents(hz(n.step), jitter(r, 4));
      v.bell(t, f * 2, 0.006, 0.7);
      return v.pluck(t, f, 0.05, 0.9, 0.12);
    }),
  );
  return { left: () => end + TAIL - ctx.currentTime, stop: () => {} };
};
