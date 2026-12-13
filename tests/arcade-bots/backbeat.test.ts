// @vitest-environment jsdom
import { expect, it } from "vitest";
import { buildChart, HARD, NORMAL } from "../../src/vendor/pulsegrid/chart";
import { renderSong, SONGS } from "../../src/vendor/pulsegrid/songs";
import { Run } from "../../src/worlds/arcade/games/backbeat/run";
import { bench, report, spread, type Rand, type Skill } from "./harness";

const CHARTS = [
  buildChart(renderSong(SONGS[0]), NORMAL),
  buildChart(renderSong(SONGS[2]), NORMAL),
  buildChart(renderSong(SONGS[1]), NORMAL),
  buildChart(renderSong(SONGS[3]), HARD),
];
const SIGMA: Record<Skill, number> = { random: 0, competent: 0.045, perfect: 0.014 };
const SKIP: Record<Skill, number> = { random: 0, competent: 0.05, perfect: 0.005 };
const STRAY: Record<Skill, number> = { random: 0, competent: 0.03, perfect: 0.003 };
const gauss = (rnd: Rand) => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());

function presses(skill: Skill, rnd: Rand, chart: (typeof CHARTS)[number]) {
  const out: [number, number][] = [];
  if (skill === "random") {
    for (let t = 0; t < chart.duration; t += 0.08 + rnd() * 0.25) out.push([t, Math.floor(rnd() * 4)]);
    return out;
  }
  for (const n of chart.notes) {
    if (rnd() < SKIP[skill]) continue;
    out.push([n.t + gauss(rnd) * SIGMA[skill], n.lane]);
    if (rnd() < STRAY[skill]) out.push([n.t + 0.05, (n.lane + 1 + Math.floor(rnd() * 3)) % 4]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}

function play(r: Run, list: [number, number][]) {
  let i = 0;
  let t = -1;
  for (; r.state === "playing"; t += 1 / 120) {
    while (i < list.length && list[i][0] <= t) {
      r.press(list[i][1], list[i][0]);
      i++;
    }
    r.update(t);
  }
  return t;
}

it("backbeat: mashing and random pressing fail, competent clears most songs, perfect still drops points", () => {
  const b = bench((skill, rnd, run) => {
    const chart = CHARTS[run % CHARTS.length];
    const r = new Run(chart);
    const time = play(r, presses(skill, rnd, chart));
    return { time, score: r.score };
  });
  console.log(report("backbeat", b, "points"));
  const mash = CHARTS.map((chart) => {
    const r = new Run(chart);
    const list: [number, number][] = [];
    for (let t = 0; t < chart.duration; t += 0.1) for (let lane = 0; lane < 4; lane++) list.push([t, lane]);
    return play(r, list);
  });
  console.log(`masher (all four lanes every 0.1 s): fails after ${spread(mash).median.toFixed(1)} s median`);
  expect(Math.max(...mash)).toBeLessThan(15);
  expect(b.random.score.median).toBeLessThan(50000);
  expect(b.competent.score.median).toBeGreaterThan(300000);
  expect(b.perfect.score.median).toBeGreaterThan(b.competent.score.median);
  expect(b.perfect.score.median).toBeLessThan(1000000);
});
