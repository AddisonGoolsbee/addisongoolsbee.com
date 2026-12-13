import { it } from "vitest";
import { createBot, type Skill } from "../../../src/worlds/arcade/games/tidewarden/bots";
import { create, mulberry32, step, take } from "../../../src/worlds/arcade/games/tidewarden/sim";

const N = Number(process.env.TUNE_RUNS ?? 40);
const CAP = 420;
const q = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(p * xs.length))];

it("tune", () => {
  for (const skill of ["random", "competent", "perfect"] as Skill[]) {
    const r = [];
    const hitsAt: number[] = [];
    for (let i = 0; i < N; i++) {
      const s = create(1000 + i);
      const bot = createBot(skill, mulberry32(7 + i));
      while (!s.over && s.t < CAP) {
        step(s, bot.input(s));
        for (const e of take(s)) if (e.kind === "hit") hitsAt.push(Math.floor(s.t / 30));
      }
      r.push({ t: s.t, score: s.score, hits: s.hits });
    }
    const hist = Array.from({ length: 20 }, (_, i) => hitsAt.filter((h) => h === i).length).join(" ");
    console.log(`${skill} t p10/50/90 ${[0.1, 0.5, 0.9].map((p) => Math.round(q(r.map((x) => x.t), p))).join("/")} score ${[0.1, 0.5, 0.9].map((p) => q(r.map((x) => x.score), p)).join("/")} hits med ${q(r.map((x) => x.hits), 0.5)} | hits per 30s: ${hist}`);
  }
}, 600_000);
