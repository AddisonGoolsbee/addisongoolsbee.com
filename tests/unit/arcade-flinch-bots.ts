import { Flinch, SIDES, type Side } from "../../src/worlds/arcade/games/flinch/rules";

export const seeded = (seed: number) => {
  let s = seed % 2147483647 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
};

const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

export interface Skill {
  name: string;
  react: number;
  spread: number;
  extra: number;
  fooled: number;
  wrong: number;
  baited: number;
  random?: boolean;
}

export const SKILLS: Skill[] = [
  { name: "random", react: 0, spread: 0, extra: 0, fooled: 0, wrong: 0, baited: 0, random: true },
  { name: "competent", react: 285, spread: 45, extra: 95, fooled: 0.05, wrong: 0.025, baited: 0.2 },
  { name: "near perfect", react: 200, spread: 18, extra: 55, fooled: 0.008, wrong: 0.004, baited: 0.03 },
];

export interface Run {
  seconds: number;
  score: number;
  rounds: number;
  wins: number;
}

const STEP = 5;
const CAP = 30 * 60 * 1000;

export function runBot(skill: Skill, seed: number): Run {
  const game = new Flinch(seeded(seed));
  const r = seeded(seed * 7919 + 13);
  const queue: { at: number; side: Side }[] = [];
  let now = 0;
  game.press("left", 0, 0);
  let nextRandom = 300;
  while (!game.over && now < CAP) {
    now += STEP;
    game.advance(now);
    for (const e of game.take()) {
      if (skill.random) continue;
      if (e.kind === "decoy" && r() < skill.fooled) queue.push({ at: now + skill.react + gauss(r) * skill.spread, side: e.decoy.side });
      if (e.kind === "signal") {
        if (e.flare === "red") {
          if (r() < skill.baited) queue.push({ at: now + skill.react + gauss(r) * skill.spread, side: e.sides[0] });
          continue;
        }
        let t = now + Math.max(130, skill.react + gauss(r) * skill.spread);
        for (const side of e.sides) {
          const aim = r() < skill.wrong ? SIDES.filter((s) => s !== side)[Math.floor(r() * 2)] : side;
          queue.push({ at: t, side: aim });
          t += skill.extra * (0.7 + r() * 0.6);
        }
      }
    }
    if (skill.random && now >= nextRandom) {
      game.press(SIDES[Math.floor(r() * 3)], now, now);
      nextRandom = now + 150 + r() * 1400;
    }
    queue.sort((a, b) => a.at - b.at);
    while (queue.length && queue[0].at <= now) {
      const p = queue.shift()!;
      const phase = game.phase;
      if (phase === "standoff" || phase === "signal") game.press(p.side, p.at, now);
    }
    if (game.phase === "hit" || game.phase === "won") queue.length = 0;
  }
  return { seconds: now / 1000, score: game.score, rounds: game.round, wins: game.wins };
}

export function spread(runs: Run[], key: keyof Run) {
  const v = runs.map((x) => x[key]).sort((a, b) => a - b);
  const q = (p: number) => v[Math.min(v.length - 1, Math.floor(p * v.length))];
  return { p10: q(0.1), median: q(0.5), p90: q(0.9) };
}
