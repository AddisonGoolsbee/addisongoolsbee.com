import { describe, expect, it } from "vitest";
import { createRhythm, windowFor } from "../../src/features/neighbor/concert/rhythm";
import { BEAT, PIECE_SECONDS, SECTIONS } from "../../src/features/neighbor/concert/score";

const DT = 0.005;

function play(tapper: (r: ReturnType<typeof createRhythm>, t: number, last: number) => boolean, limit = PIECE_SECONDS * 8) {
  const r = createRhythm(SECTIONS);
  r.start(0);
  const takes: number[] = SECTIONS.map(() => 0);
  let ended: number | null = null;
  let bloom = 0;
  for (let t = 0; t < limit && ended === null; t += DT) {
    for (const e of r.step(t)) {
      if (e.kind === "end") ended = e.at;
      else takes[e.index] = Math.max(takes[e.index], e.take);
    }
    if (tapper(r, t, t - DT)) r.tap(t);
    expect(r.bloom).toBeGreaterThanOrEqual(bloom);
    bloom = r.bloom;
  }
  return { ended, takes, r };
}

const onClaps = (offset: number) => (r: ReturnType<typeof createRhythm>, t: number, last: number) =>
  r.segments().some((s) => r.clapsOf(s).some((c) => c + offset > last && c + offset <= t));

describe("concert rhythm", () => {
  it("lasts between a minute and a minute and a half", () => {
    expect(PIECE_SECONDS).toBeGreaterThan(60);
    expect(PIECE_SECONDS).toBeLessThan(90);
  });

  it("a clean player plays the piece straight through and blooms fully", () => {
    const { ended, takes, r } = play(onClaps(0.02));
    expect(ended).not.toBeNull();
    expect(ended!).toBeCloseTo(PIECE_SECONDS, 1);
    expect(takes.every((t) => t === 0)).toBe(true);
    expect(r.bloom).toBe(1);
    expect(r.misses).toBe(0);
    expect(r.total).toBe(SECTIONS.reduce((n, s) => n + s.claps.length, 0));
  });

  it("judges a tap by its distance to the nearest clap beat", () => {
    const r = createRhythm(SECTIONS);
    r.start(0);
    const first = SECTIONS[0].length + SECTIONS[1].claps[0];
    r.step(first);
    expect(r.tap(first - 0.5).kind).toBe("miss");
    expect(r.tap(first + windowFor(0) + 0.02).kind).toBe("miss");
    const hit = r.tap(first + 0.03);
    expect(hit).toMatchObject({ kind: "hit", beat: 0, perfect: true });
    expect(r.tap(first + 0.04).kind).toBe("miss");
  });

  it("taps during the count in are rests, not misses", () => {
    const r = createRhythm(SECTIONS);
    r.start(0);
    r.step(1);
    expect(r.tap(1).kind).toBe("rest");
    expect(r.misses).toBe(0);
  });

  it("silence never fails and never finishes: he waits on the first phrase", () => {
    const { ended, r } = play(() => false, PIECE_SECONDS * 2);
    expect(ended).toBeNull();
    expect(r.section).toBe(1);
    expect(r.take).toBeGreaterThan(3);
    expect(r.bloom).toBe(0);
  });

  it("a sloppy player always finishes, at most a few takes per phrase", () => {
    for (const phase of [0.17, 0.25, 0.31, -0.2]) {
      let next = phase;
      const { ended, takes } = play((_r, t) => {
        if (t < next) return false;
        next += BEAT;
        return true;
      });
      expect(ended, `phase ${phase}`).not.toBeNull();
      expect(Math.max(...takes)).toBeLessThanOrEqual(3);
    }
  });

  it("anyone who keeps clapping finishes, whatever the timing", () => {
    for (const every of [BEAT * 0.5, BEAT * 0.9, BEAT * 1.3]) {
      let next = 0.11;
      const { ended } = play((_r, t) => {
        if (t < next) return false;
        next += every;
        return true;
      }, PIECE_SECONDS * 12);
      expect(ended, `every ${every.toFixed(2)} s`).not.toBeNull();
    }
  });

  it("slightly early claps count, all the way to the last one", () => {
    const { ended, takes } = play(onClaps(-0.05));
    expect(ended).not.toBeNull();
    expect(takes.every((t) => t === 0)).toBe(true);
  });
});
