import { createBot, type Skill } from "../../src/worlds/arcade/games/tidewarden/bots";
import { create, mulberry32, step, take, type Sim } from "../../src/worlds/arcade/games/tidewarden/sim";

export const RUNS = 200;
const CAP = 420;

export function play(skill: Skill, rnd: () => number, run: number, size?: Pick<Sim, "w" | "h">) {
  const s = create(1000 + run, size);
  const bot = createBot(skill, rnd);
  while (!s.over && s.t < CAP) {
    step(s, bot.input(s));
    take(s);
  }
  return { time: s.t, score: s.score, hits: s.hits, over: s.over, lit: s.lit };
}

export const runs = (skill: Skill, size?: Pick<Sim, "w" | "h">) => Array.from({ length: RUNS }, (_, i) => play(skill, mulberry32(7 + i), i, size));

export const q = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(p * xs.length))];
const spread = (xs: number[]) => `p10 ${Math.round(q(xs, 0.1))} median ${Math.round(q(xs, 0.5))} p90 ${Math.round(q(xs, 0.9))}`;

export function report(skill: Skill, r: ReturnType<typeof runs>) {
  console.log(`${skill}: survival s ${spread(r.map((x) => x.time))} | score ${spread(r.map((x) => x.score))} | hits ${spread(r.map((x) => x.hits))} | beacons lit ${spread(r.map((x) => x.lit))} | died ${r.filter((x) => x.over).length}/${RUNS}`);
}
