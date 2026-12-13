import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Climb } from "../../../src/worlds/arcade/games/hopspire/climb";
import { SECTIONS, sectionAt } from "../../../src/worlds/arcade/games/hopspire/mountain";
import { createRig, REACH, STEP } from "../../../src/worlds/arcade/games/hopspire/rig";
import { seeded } from "./noisy";
import type { Jump } from "./search";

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

export interface Result {
  peak: number;
  summit: number | null;
  time: number;
  falls: number;
  sections: number;
}

const gauss = (rand: () => number) => Math.sqrt(-2 * Math.log(Math.max(1e-9, rand()))) * Math.cos(2 * Math.PI * rand());
const near = (x: number, y: number, l: { x: number; y: number }) => Math.abs(x - l.x) < 0.6 && Math.abs(y - l.y) < 0.3;

function perform(c: Climb, j: Jump, cap: number) {
  const bounced = c.rig.mode === "air";
  while (c.rig.mode === "planted" && c.time < cap) c.tick({ aim: j.aim, hold: c.rig.hold + STEP < j.hold });
  let air = 0;
  while (c.time < cap && !c.done) {
    const late = bounced || air * STEP > 0.12;
    c.tick({ aim: late ? j.air : j.aim, hold: late });
    air++;
    const events = c.drain();
    if (c.catching) continue;
    if (events.some((e) => e.kind === "caught")) continue;
    if (c.rig.mode === "planted") return;
    if (air > 2 && events.some((e) => e.kind === "hop" && e.mat === "drum")) return;
    if (air * STEP > 6) return;
  }
}

export function climb(level: Level, seed: number, cap = 480): Result {
  const rand = seeded(seed);
  const c = new Climb();
  let k = 0;
  const seen = new Set<number>();
  while (c.time < cap && !c.done) {
    let j: Jump;
    if (level.name === "random") j = { aim: (rand() * 2 - 1) * REACH, hold: rand() * 0.8, air: (rand() * 2 - 1) * REACH };
    else {
      const p = plan.jumps[Math.min(k, plan.jumps.length - 1)];
      j = { aim: p.aim + gauss(rand) * level.aim, hold: Math.max(0.01, p.hold + gauss(rand) * level.hold), air: p.air + gauss(rand) * level.aim };
    }
    perform(c, j, cap);
    seen.add(c.section);
    if (level.name === "random" || c.done) continue;
    const x = c.rig.fx;
    const y = c.rig.fy;
    if (k < plan.lands.length && near(x, y, plan.lands[k])) {
      k++;
      continue;
    }
    let m = -1;
    for (let i = plan.lands.length - 1; i >= 0; i--)
      if (near(x, y, plan.lands[i])) {
        m = i;
        break;
      }
    k = m >= 0 ? m + 1 : rejoin(c, rand, k);
  }
  return { peak: Math.floor(c.peak), summit: c.done ? c.time : null, time: c.time, falls: c.falls.reduce((a, b) => a + b, 0), sections: seen.size };
}

function rejoin(c: Climb, rand: () => number, k: number) {
  if (c.rig.mode === "air") return k;
  const x = c.rig.fx;
  const y = c.rig.fy;
  let best = -1;
  for (let i = 0; i < plan.lands.length; i++) {
    const l = plan.lands[i];
    if (l.y > y + 0.3) continue;
    if (best < 0 || l.y > plan.lands[best].y + 0.01 || (Math.abs(l.y - plan.lands[best].y) < 0.01 && Math.abs(l.x - x) < Math.abs(plan.lands[best].x - x))) best = i;
  }
  const l = plan.lands[best];
  const cost = 1.5 + Math.abs(l.x - x) * 0.25 + (y - l.y) * 0.4 + rand();
  c.time += cost;
  c.rig = createRig(l.x, l.y + 0.02);
  c.lastFoot = l.y;
  for (let i = 0; i < 240 && c.rig.mode !== "planted"; i++) c.tick({ aim: 0, hold: true });
  c.drain();
  return best + 1;
}

export const pct = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
};

export function table(level: Level, runs: number, cap?: number) {
  const out = Array.from({ length: runs }, (_, i) => climb(level, 1000 + i, cap));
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
    out,
  };
}
