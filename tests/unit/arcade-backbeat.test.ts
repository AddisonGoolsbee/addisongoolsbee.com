// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { buildChart, HARD, JUDGE, judgeFor, NORMAL } from "../../src/vendor/pulsegrid/chart";
import { renderSong, SONGS } from "../../src/vendor/pulsegrid/songs";
import { LIFE_MAX, Run, STRAY_LIFE } from "../../src/worlds/arcade/games/backbeat/run";
import { INTERVAL, Sync, TOTAL, WARMUP } from "../../src/worlds/arcade/games/backbeat/sync";

const chartFor = (i: number, diff = NORMAL) => buildChart(renderSong(SONGS[i]), diff);

describe("backbeat charts", () => {
  it("every song renders whole bars and builds a playable four lane chart from its own music", () => {
    expect(SONGS.length).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < SONGS.length; i++) {
      const rendered = renderSong(SONGS[i]);
      const chart = buildChart(rendered, NORMAL);
      expect(chart.notes.length).toBeGreaterThan(80);
      const lanes = new Set(chart.notes.map((n) => n.lane));
      expect([...lanes].sort()).toEqual([0, 1, 2, 3]);
      const times = new Set(rendered.events.map((e) => e.t.toFixed(4)));
      for (const n of chart.notes) expect(times.has(n.t.toFixed(4))).toBe(true);
      for (let k = 1; k < chart.notes.length; k++) expect(chart.notes[k].t).toBeGreaterThanOrEqual(chart.notes[k - 1].t);
      expect(chart.notes.at(-1)!.t).toBeLessThan(chart.duration);
    }
  });

  it("harder charts are denser", () => {
    expect(chartFor(3, HARD).notes.length).toBeGreaterThan(chartFor(3, NORMAL).notes.length);
  });

  it("judges by the PULSEGRID windows", () => {
    expect(judgeFor(0.03)).toBe(JUDGE.PERFECT);
    expect(judgeFor(-0.08)).toBe(JUDGE.GREAT);
    expect(judgeFor(0.13)).toBe(JUDGE.GOOD);
    expect(judgeFor(0.17)).toBe(JUDGE.MISS);
  });
});

describe("backbeat run", () => {
  it("a flawless run scores exactly a million", () => {
    const run = new Run(chartFor(0));
    for (const n of [...run.notes]) {
      run.update(n.t);
      const hit = run.press(n.lane, n.t);
      expect(hit !== "stray" && hit?.judge).toBe(JUDGE.PERFECT);
    }
    run.update(run.chart.duration + 2);
    expect(run.state).toBe("finished");
    expect(run.score).toBe(1000000);
    expect(run.grade).toBe("SSS");
    expect(run.maxCombo).toBe(run.notes.length);
  });

  it("unplayed notes pass as misses, drain the life and fail the run", () => {
    const run = new Run(chartFor(1));
    let t = 0;
    while (run.state === "playing" && t < run.chart.duration) run.update((t += 0.05));
    expect(run.state).toBe("failed");
    expect(run.life).toBe(0);
    expect(run.counts.MISS).toBeGreaterThanOrEqual(LIFE_MAX / 6);
    expect(run.score).toBe(0);
  });

  it("a press with no note in its lane is a stray that breaks the combo and costs life and points", () => {
    const run = new Run(chartFor(0));
    const [a, b] = run.notes;
    const empty = [0, 1, 2, 3].find((l) => !run.notes.some((n) => n.lane === l && Math.abs(n.t - a.t) < 0.3))!;
    run.press(a.lane, a.t);
    expect(run.combo).toBe(1);
    const before = { life: run.life, score: run.score };
    expect(run.press(empty, a.t)).toBe("stray");
    expect(run.combo).toBe(0);
    expect(run.life).toBe(before.life - STRAY_LIFE);
    expect(run.score).toBeLessThan(before.score);
    expect(run.strays).toBe(1);
    run.update(b.t + 0.3);
    expect(run.combo).toBe(0);
  });

  it("mashing every lane at once fails the song", () => {
    const run = new Run(chartFor(0));
    for (let t = 0; t < run.chart.duration && run.state === "playing"; t += 0.1) {
      run.update(t);
      for (let lane = 0; lane < 4; lane++) run.press(lane, t);
    }
    expect(run.state).toBe("failed");
  });

  it("reports which lanes are due for a test bot", () => {
    const run = new Run(chartFor(2));
    const n = run.notes[0];
    expect(run.due(n.t)).toContain(n.lane);
    expect(run.due(n.t - 1)).toEqual([]);
  });
});

describe("backbeat sync", () => {
  it("suggests the offset that cancels a steady late tap", () => {
    const sync = new Sync(10);
    const ticks: number[] = [];
    sync.schedule(100, (t) => ticks.push(t));
    expect(ticks).toHaveLength(TOTAL);
    for (let i = 0; i < TOTAL; i++) sync.tap(10 + i * INTERVAL + 0.04);
    expect(sync.taps).toHaveLength(TOTAL - WARMUP);
    expect(sync.suggestion()).toBe(-40);
    expect(sync.done(10 + TOTAL * INTERVAL + 1)).toBe(true);
  });

  it("needs enough taps and clamps wild offsets", () => {
    const few = new Sync(0);
    for (let i = WARMUP; i < WARMUP + 3; i++) few.tap(i * INTERVAL);
    expect(few.suggestion()).toBeNull();
    const wild = new Sync(0);
    for (let i = WARMUP; i < TOTAL; i++) wild.tap(i * INTERVAL - 0.24);
    expect(wild.suggestion()).toBe(200);
  });
});
