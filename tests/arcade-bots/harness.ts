import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export type Skill = "random" | "competent" | "perfect";
export const SKILLS: readonly Skill[] = ["random", "competent", "perfect"];
export type Rand = () => number;

export interface Run {
  time: number;
  score: number;
}

export interface Spread {
  min: number;
  p10: number;
  median: number;
  p90: number;
  max: number;
  mean: number;
}

export interface Stats {
  runs: number;
  time: Spread;
  score: Spread;
}

export type Bench = Record<Skill, Stats>;

export function seeded(seed: number): Rand {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const chance = (rnd: Rand, p: number) => rnd() < p;
export const pick = <T>(rnd: Rand, items: readonly T[]) => items[Math.floor(rnd() * items.length)];

export function spread(values: number[]): Spread {
  const s = [...values].sort((a, b) => a - b);
  const at = (q: number) => s[Math.min(s.length - 1, Math.floor(q * s.length))];
  return { min: s[0], p10: at(0.1), median: at(0.5), p90: at(0.9), max: s[s.length - 1], mean: s.reduce((a, b) => a + b, 0) / s.length };
}

export function loop(dt: number, limit: number, step: (t: number) => boolean) {
  let t = 0;
  while (t < limit && step(t)) t += dt;
  return Math.min(t, limit);
}

export function bench(play: (skill: Skill, rnd: Rand, run: number) => Run, runs = 200): Bench {
  const out = {} as Bench;
  SKILLS.forEach((skill, k) => {
    const results: Run[] = [];
    for (let i = 0; i < runs; i++) {
      const r = play(skill, seeded(1 + i * 7919 + k * 104729), i);
      if (!Number.isFinite(r.time) || !Number.isFinite(r.score)) throw new Error(`${skill} run ${i} returned ${JSON.stringify(r)}`);
      results.push(r);
    }
    out[skill] = { runs, time: spread(results.map((r) => r.time)), score: spread(results.map((r) => r.score)) };
  });
  return out;
}

const fmt = (n: number) => (Math.abs(n) >= 100 ? Math.round(n).toLocaleString("en-US") : String(Math.round(n * 10) / 10));

export function table(b: Bench, unit = "points") {
  const rows = [`| bot | runs | survival p10 / median / p90 (s) | ${unit} p10 / median / p90 | best |`, "|---|---|---|---|---|"];
  for (const s of SKILLS) {
    const { time, score, runs } = b[s];
    rows.push(`| ${s} | ${runs} | ${fmt(time.p10)} s / ${fmt(time.median)} s / ${fmt(time.p90)} s | ${fmt(score.p10)} / ${fmt(score.median)} / ${fmt(score.p90)} | ${fmt(score.max)} |`);
  }
  return rows.join("\n");
}

export function report(id: string, b: Bench, unit = "points") {
  const md = `# ${id}\n\n${table(b, unit)}\n`;
  const dir = join(process.cwd(), "test-results", "arcade-bots");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${id}.md`), md);
  writeFileSync(join(dir, `${id}.json`), JSON.stringify(b, null, 2));
  return md;
}
