import { describe, expect, it } from "vitest";
import { createBot, type Skill } from "../../src/worlds/arcade/games/tidewarden/bots";
import { create, mulberry32, step, take } from "../../src/worlds/arcade/games/tidewarden/sim";

const RUNS = 200;
const CAP = 600;

function runs(skill: Skill) {
  const out = [];
  for (let i = 0; i < RUNS; i++) {
    const s = create(1000 + i);
    const bot = createBot(skill, mulberry32(7 + i));
    while (!s.over && s.t < CAP) {
      step(s, bot.input(s));
      take(s);
    }
    out.push({ t: s.t, score: s.score, hits: s.hits, over: s.over });
  }
  return out;
}

const q = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(p * xs.length))];
const spread = (xs: number[]) => `p10 ${Math.round(q(xs, 0.1))} median ${Math.round(q(xs, 0.5))} p90 ${Math.round(q(xs, 0.9))}`;

describe("tidewarden bots, 200 runs each", () => {
  const report = (skill: Skill, r: ReturnType<typeof runs>) => {
    const line = `${skill}: survival s ${spread(r.map((x) => x.t))} | score ${spread(r.map((x) => x.score))} | died ${r.filter((x) => x.over).length}/${RUNS}`;
    console.log(line);
  };

  it("random loses fast", () => {
    const r = runs("random");
    report("random", r);
    expect(q(r.map((x) => x.t), 0.5)).toBeLessThan(60);
    expect(r.every((x) => x.over)).toBe(true);
  });

  let competent = 0;
  it("competent lasts a satisfying while", () => {
    const r = runs("competent");
    competent = q(r.map((x) => x.t), 0.5);
    report("competent", r);
    const median = q(r.map((x) => x.t), 0.5);
    expect(median).toBeGreaterThan(120);
    expect(median).toBeLessThan(330);
  });

  it("near perfect is still pushed", () => {
    const r = runs("perfect");
    report("perfect", r);
    expect(q(r.map((x) => x.t), 0.5)).toBeGreaterThan(competent);
    expect(q(r.map((x) => x.hits), 0.5)).toBeGreaterThanOrEqual(3);
  });
});
