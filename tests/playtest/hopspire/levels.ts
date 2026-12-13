import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Climb } from "../../../src/worlds/arcade/games/hopspire/climb";
import { SECTIONS, sectionAt, START } from "../../../src/worlds/arcade/games/hopspire/mountain";
import { REACH, STEP } from "../../../src/worlds/arcade/games/hopspire/rig";
import { seeded } from "./noisy";
import { jump as simulate, start, type Jump } from "./search";
import type { Rig } from "../../../src/worlds/arcade/games/hopspire/rig";

export type Plan = { jumps: Jump[]; lands: { x: number; y: number }[] };
export const plan: Plan = JSON.parse(readFileSync(resolve(__dirname, "plan.json"), "utf8"));

export interface Level {
  name: string;
  aim: number;
  hold: number;
}

export const LEVELS: Level[] = [
  { name: "random", aim: NaN, hold: NaN },
  { name: "competent", aim: (3 * Math.PI) / 180, hold: 0.04 },
  { name: "near perfect", aim: (1 * Math.PI) / 180, hold: 0.012 },
];

export const tries = new Map<number, [number, number]>();

export interface Result {
  peak: number;
  summit: number | null;
  time: number;
  falls: number;
  sections: number;
}

const gauss = (rand: () => number) => Math.sqrt(-2 * Math.log(Math.max(1e-9, rand()))) * Math.cos(2 * Math.PI * rand());
const near = (x: number, y: number, l: { x: number; y: number }) => Math.abs(x - l.x) < 0.6 && Math.abs(y - l.y) < 0.3;

function perform(c: Climb, j: Jump, cap: number, onCatch: () => void = () => {}) {
  const bounced = c.rig.mode === "air";
  while (c.rig.mode === "planted" && c.time < cap) c.tick({ aim: j.aim, hold: c.rig.hold + STEP < j.hold });
  let air = 0;
  while (c.time < cap && !c.done) {
    const late = bounced || air * STEP > 0.12;
    c.tick({ aim: late ? j.air : j.aim, hold: late });
    air++;
    const events = c.drain();
    if (events.some((e) => e.kind === "catch")) onCatch();
    if (c.catching) continue;
    if (events.some((e) => e.kind === "caught")) return;
    if (c.rig.mode === "planted") return;
    if (air > 2 && events.some((e) => e.kind === "hop" && e.mat === "drum")) return;
    if (air * STEP > 6) return;
  }
}

export type Skill = "random" | "competent" | "perfect";
const BY_SKILL: Record<Skill, Level> = { random: LEVELS[0], competent: LEVELS[1], perfect: LEVELS[2] };

export const play = (skill: Skill, rnd: () => number, run: number) => {
  void run;
  const r = climb(BY_SKILL[skill], rnd);
  return { time: r.summit ?? r.time, score: r.peak, summit: r.summit, falls: r.falls };
};

const states: Rig[] = (() => {
  const out: Rig[] = [];
  let r = start();
  out.push({ ...r });
  for (const j of plan.jumps) {
    r = simulate(r, j).rig;
    out.push({ ...r });
  }
  return out;
})();

export function climb(level: Level, rand: () => number, cap = 300): Result {
  const c = new Climb();
  let k = 0;
  const seen = new Set<number>();
  while (c.time < cap && !c.done) {
    if (level.name === "random") {
      perform(c, { aim: (rand() * 2 - 1) * REACH, hold: rand() * 0.8, air: (rand() * 2 - 1) * REACH }, cap);
      seen.add(c.section);
      continue;
    }
    const p = plan.jumps[k];
    const j = { aim: p.aim + gauss(rand) * level.aim, hold: Math.max(0.01, p.hold + gauss(rand) * level.hold), air: p.air + gauss(rand) * level.aim };
    let caught = false;
    c.rig = { ...states[k] };
    c.lastFoot = c.apex = states[k].fy;
    perform(c, j, cap, () => (caught = true));
    seen.add(c.section);
    if (c.done) break;
    const t = tries.get(k) ?? [0, 0];
    t[0]++;
    tries.set(k, t);
    if (!caught && near(c.rig.fx, c.rig.fy, plan.lands[k])) {
      k++;
      continue;
    }
    t[1]++;
    const y = caught ? c.rig.fy - 0.6 : c.rig.fy;
    let back = 0;
    for (let i = 0; i <= k; i++) if (footholds[i] && (i === 0 ? START[1] : plan.lands[i - 1].y) <= y + 0.3) back = i;
    if (!caught) c.time += 1.5 + (c.rig.fy < plan.lands[k].y - 4 ? 2 : 0) + rand();
    k = back;
  }
  return { peak: Math.floor(c.peak), summit: c.done ? c.time : null, time: c.time, falls: c.falls.reduce((a, b) => a + b, 0), sections: seen.size };
}

const footholds = states.map((r) => r.mode === "planted" && r.ny > 0.7);

export const pct = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
};

export function table(level: Level, runs: number, cap?: number) {
  tries.clear();
  const out = Array.from({ length: runs }, (_, i) => climb(level, seeded(1000 + i), cap));
  const peaks = out.map((r) => r.peak);
  const summits = out.filter((r) => r.summit !== null).map((r) => r.summit!);
  return {
    level: level.name,
    runs,
    peak: { p10: pct(peaks, 0.1), median: pct(peaks, 0.5), p90: pct(peaks, 0.9) },
    summited: summits.length,
    summit: summits.length ? { p10: Math.round(pct(summits, 0.1)), median: Math.round(pct(summits, 0.5)), p90: Math.round(pct(summits, 0.9)) } : null,
    falls: pct(out.map((r) => r.falls), 0.5),
    sections: SECTIONS.length,
    reached: pct(out.map((r) => sectionAt(r.peak)), 0.5),
    worst: [...tries].filter(([, [n]]) => n >= 5).sort((a, b) => b[1][1] / b[1][0] - a[1][1] / a[1][0]).slice(0, 8).map(([i, [n, m]]) => `#${i}@${plan.lands[i - 1]?.x.toFixed(1) ?? "start"},${plan.lands[i - 1]?.y.toFixed(1) ?? 0}:${Math.round((m / n) * 100)}%/${n}`),
    out,
  };
}
