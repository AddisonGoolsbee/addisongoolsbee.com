import { createBot, type Skill } from "../../src/worlds/arcade/games/tiltglobe/bot";
import { create, step, take, STEP } from "../../src/worlds/arcade/games/tiltglobe/sim";
import { tracks } from "../../src/worlds/arcade/games/tiltglobe/tracks";
import { seeded, spread, type Spread } from "./harness";

export interface Outcome {
  finished: boolean;
  time: number;
  gates: number;
  inOrder: boolean;
  falls: number;
}

export function run(index: number, skill: Skill, seed: number, cap: number): Outcome {
  const track = tracks()[index];
  const sim = create(track);
  const bot = createBot(skill, seeded(seed), track);
  const seen: number[] = [];
  while (!sim.done && sim.t < cap) {
    step(sim, bot.input(sim));
    for (const e of take(sim)) if (e.kind === "gate") seen.push(e.k);
    if (![...sim.p, ...sim.v].every(Number.isFinite)) throw new Error(`${track.id} ${skill} ${seed} went NaN at ${sim.t.toFixed(2)} s`);
  }
  for (let i = 0; i < 2 / STEP; i++) step(sim, { x: 0, y: 0 });
  return { finished: sim.done, time: sim.t, gates: sim.cp, inOrder: seen.every((k, i) => k === i + 1), falls: sim.falls };
}

export interface Row {
  skill: Skill;
  runs: number;
  finished: number;
  time: Spread;
  gates: Spread;
  falls: Spread;
  ordered: number;
}

export function batch(index: number, skill: Skill, runs: number, cap: number, seed0 = 1): Row {
  const out: Outcome[] = [];
  for (let i = 0; i < runs; i++) out.push(run(index, skill, seed0 + i * 7919, cap));
  const done = out.filter((o) => o.finished);
  return {
    skill,
    runs,
    finished: done.length,
    time: spread((done.length ? done : out).map((o) => o.time)),
    gates: spread(out.map((o) => o.gates)),
    falls: spread(out.map((o) => o.falls)),
    ordered: out.filter((o) => o.inOrder).length,
  };
}

export function line(name: string, r: Row) {
  return `| ${name} | ${r.skill} | ${r.runs} | ${r.finished}/${r.runs} | ${r.time.p10.toFixed(0)} s / ${r.time.median.toFixed(0)} s / ${r.time.p90.toFixed(0)} s | ${r.gates.median} (min ${r.gates.min}) | ${r.falls.median} (max ${r.falls.max}) |`;
}

export function suite(index: number, runs = { random: 4, competent: 8, perfect: 4 }) {
  const name = tracks()[index].name;
  const competent = batch(index, "competent", runs.competent, 600);
  const cap = competent.time.max * 1.25;
  const random = batch(index, "random", runs.random, cap);
  const perfect = batch(index, "perfect", runs.perfect, 600, 101);
  const md = [line(name, random), line(name, competent), line(name, perfect)].join("\n");
  console.log(`${name}, random capped at ${cap.toFixed(0)} s (1.25 x the slowest competent run)\n${md}`);
  return { random, competent, perfect, cap, gates: tracks()[index].gates.length - 1, md };
}
