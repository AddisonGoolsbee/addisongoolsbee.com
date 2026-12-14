import { describe, expect, it } from "vitest";
import { HOLD_MS, KEEP, meter, pulse, RECORD, stretch } from "../../src/features/speedclap/rate";

const FRAME = 1000 / 60;

function run(rates: { from: number; to: number; every: number }[], until: number) {
  const m = meter();
  const changes: { at: number; change: string }[] = [];
  const hits = rates.flatMap(({ from, to, every }) => Array.from({ length: Math.floor((to - from) / every) }, (_, k) => from + k * every)).sort((a, b) => a - b);
  let h = 0;
  let shownMax = 0;
  for (let t = 0; t <= until; t += FRAME) {
    while (h < hits.length && hits[h] <= t) {
      const c = m.hit(hits[h++]);
      if (c) changes.push({ at: t, change: c });
    }
    const c = m.tick(t);
    if (c) changes.push({ at: t, change: c });
    shownMax = Math.max(shownMax, m.shown);
  }
  return { m, changes, shownMax };
}

describe("clap rate", () => {
  it("the live pulse settles on the clapping rate and drains when you stop", () => {
    const p = pulse();
    for (let t = 0; t < 6000; t += 100) p.hit(t);
    expect(p.read(5950)).toBeGreaterThan(9.5);
    expect(p.read(5950)).toBeLessThan(10.5);
    expect(p.read(9000)).toBeLessThan(0.5);
  });

  it("the three second stretch is the plain average over its window", () => {
    const s = stretch();
    for (let k = 0; k < 59; k++) s.hit(k * 50);
    expect(s.average(2950)).toBeCloseTo((59 * 1000) / HOLD_MS);
    expect(s.average(2950)).toBeGreaterThan(RECORD);
    expect(s.average(6000)).toBe(0);
  });

  it("the shown number moves smoothly, never more than a clap a second per frame once going", () => {
    const m = meter();
    let prev = 0;
    let worst = 0;
    for (let t = 0, next = 0; t < 4000; t += FRAME) {
      while (next <= t) m.hit((next += 1000 / 13));
      m.tick(t);
      if (t > 1500) worst = Math.max(worst, Math.abs(m.shown - prev));
      prev = m.shown;
    }
    expect(prev).toBeGreaterThan(12);
    expect(worst).toBeLessThan(0.15);
  });

  it("thirteen a second of two finger tapping never beats the record", () => {
    const { changes, m } = run([{ from: 0, to: 10_000, every: 1000 / 13 }], 12_000);
    expect(changes).toEqual([]);
    expect(m.best).toBeCloseTo(13, 0);
  });

  it("the auto clapper at seven plus thirteen of tapping beats it after three seconds and stops soon after you do", () => {
    const { changes } = run(
      [
        { from: 0, to: 8000, every: 1000 / 7 },
        { from: 3, to: 8000, every: 1000 / 13 },
      ],
      10_000,
    );
    expect(changes.map((c) => c.change)).toEqual(["start", "stop"]);
    expect(changes[0].at).toBeGreaterThan(HOLD_MS - 200);
    expect(changes[0].at).toBeLessThan(HOLD_MS + 200);
    expect(changes[1].at).toBeGreaterThan(8000);
    expect(changes[1].at).toBeLessThan(8400);
  });

  it("a short fast burst is not sustained enough", () => {
    const { changes, shownMax } = run([{ from: 0, to: 1500, every: 1000 / 25 }], 5000);
    expect(shownMax).toBeGreaterThan(15);
    expect(changes).toEqual([]);
  });

  it("dipping a little under the record keeps the crowd, dropping below the keep line loses it", () => {
    const { changes } = run(
      [
        { from: 0, to: 4000, every: 1000 / 20 },
        { from: 4000, to: 8000, every: 1000 / 19.2 },
        { from: 8000, to: 12_000, every: 1000 / 15 },
      ],
      12_000,
    );
    expect(KEEP).toBeLessThan(RECORD);
    expect(changes.map((c) => c.change)).toEqual(["start", "stop"]);
    expect(changes[1].at).toBeGreaterThan(8000);
  });

  it("carries the stored best and only raises it", () => {
    const m = meter(17.2);
    for (let t = 0; t < 3000; t += 100) m.hit(t);
    expect(m.best).toBe(17.2);
    for (let t = 3000; t < 6000; t += 1000 / 18) m.hit(t);
    expect(m.best).toBeGreaterThan(17.2);
  });

  it("goes idle once the number has drained", () => {
    const m = meter();
    m.hit(0);
    m.tick(0);
    expect(m.idle(0)).toBe(false);
    for (let t = 0; t < 8000; t += FRAME) m.tick(t);
    expect(m.idle(8000)).toBe(true);
  });
});
