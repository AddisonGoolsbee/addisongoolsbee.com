import { think } from "../../src/worlds/arcade/games/skyfork/brain";
import { rivalSkill, rng, Storm, type Input, type Skill } from "../../src/worlds/arcade/games/skyfork/sim";

export const DT = 1 / 30;

export type Policy = (s: Storm, r: () => number, t: number) => Input;

let last: Input = { dir: 0, dash: false };
const brainy =
  (k: Skill, slip = 0): Policy =>
  (s, r) => {
    if (r() < slip) return last;
    last = think(s, "me", k, r);
    return last;
  };

export const POLICIES: Record<string, { react: number; policy: Policy }> = {
  random: {
    react: 0.4,
    policy: (_s, r) => ({ dir: ([-1, 0, 1] as const)[Math.floor(r() * 3)], dash: r() < 0.2 }),
  },
  competent: { react: 0.26, policy: brainy({ speed: 1, react: 0.28, caution: 0.72, dash: 0.45, greed: 0.6 }, 0.15) },
  perfect: { react: 0.1, policy: brainy({ speed: 1, react: 0.1, caution: 0.6, dash: 0.85, greed: 1 }) },
  idle: { react: 1, policy: () => ({ dir: 0, dash: false }) },
  "wall hugger": { react: 1, policy: () => ({ dir: -1, dash: false }) },
  "dash spammer": { react: 0.05, policy: (s, r) => ({ dir: r() < 0.5 ? -1 : 1, dash: true }) },
};

export interface Run {
  seconds: number;
  storms: number;
  score: number;
  stuns: number;
  changes: number[];
  played: number;
}

export function runBot(name: string, seed: number, capStorms = 25, rivalOf: (storm: number) => Skill = rivalSkill): Run {
  const { react, policy } = POLICIES[name];
  const s = new Storm(seed, think, rivalOf);
  const r = rng(seed * 977 + 3);
  s.begin();
  let input: Input = { dir: 0, dash: false };
  let next = 0;
  let stuns = 0;
  let played = 0;
  const changes: number[] = [];
  while (s.phase !== "over" && s.storm <= capStorms && s.clock < 1800) {
    if (s.clock >= next) {
      input = policy(s, r, s.clock);
      next = s.clock + react * (0.8 + r() * 0.4);
    }
    s.step(input, DT);
    input = { dir: input.dir, dash: false };
    for (const e of s.take()) {
      if (e.kind === "stun" && e.who === "me") stuns++;
      if (e.kind === "end") played++;
      if (e.kind === "storm" || e.kind === "swell" || e.kind === "pour") changes.push(s.clock);
    }
  }
  return { seconds: s.clock, storms: s.best, score: s.score, stuns, changes, played };
}

export function spread(runs: Run[], key: "seconds" | "storms" | "score" | "stuns" | "played") {
  const v = runs.map((x) => x[key]).sort((a, b) => a - b);
  const q = (p: number) => v[Math.min(v.length - 1, Math.floor(p * v.length))];
  return { p10: Math.round(q(0.1)), median: Math.round(q(0.5)), p90: Math.round(q(0.9)) };
}

export type BotSkill = "random" | "competent" | "perfect";

export function play(skill: BotSkill, rnd: () => number, _run: number) {
  const r = runBot(skill, Math.floor(rnd() * 1e9));
  return { time: r.seconds, score: r.score, storms: r.storms, stuns: r.stuns, played: r.played, changes: r.changes };
}
