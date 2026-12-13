import { FALL } from "../../../src/worlds/arcade/games/hopspire/climb";
import { SECTIONS, sectionAt } from "../../../src/worlds/arcade/games/hopspire/mountain";
import type { Rig } from "../../../src/worlds/arcade/games/hopspire/rig";
import { jump, search, settle, start, type Jump } from "./search";

export interface Plan {
  jumps: Jump[];
  lands: { x: number; y: number }[];
}

export interface Noise {
  aim: number;
  hold: number;
}

export interface SectionStats {
  entries: number;
  jumps: number;
  falls: number;
  metres: number;
  longest: number;
  drops: number[];
}

export interface ClimbResult {
  bell: boolean;
  jumps: number;
  sections: SectionStats[];
  stuck: { x: number; y: number }[];
  peak: number;
}

const gauss = (rand: () => number) => {
  const u = Math.max(1e-9, rand());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
};

export const seeded = (seed: number) => {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const near = (r: Rig, l: { x: number; y: number }) => Math.abs(r.fx - l.x) < 0.6 && Math.abs(r.fy - l.y) < 0.3;

export function noisyClimb(plan: Plan, noise: Noise, seed: number, maxJumps = 2500): ClimbResult {
  const rand = seeded(seed);
  const sections: SectionStats[] = SECTIONS.map((_, i) => ({ entries: i === 0 ? 1 : 0, jumps: 0, falls: 0, metres: 0, longest: 0, drops: [] }));
  const stuck: { x: number; y: number }[] = [];
  let r = start();
  let k = 0;
  let jumps = 0;
  let peak = r.fy;
  let section = 0;
  let queue: Jump[] = [];

  const land = (next: Rig, from: Rig) => {
    const drop = from.fy - next.fy;
    const s = sectionAt(from.fy);
    if (next.mode === "planted" && drop > FALL) {
      sections[s].falls++;
      sections[s].metres += drop;
      sections[s].longest = Math.max(sections[s].longest, drop);
      sections[s].drops.push(Math.round(drop));
    }
    const now = sectionAt(next.fy);
    if (next.mode === "planted" && now > section) for (let i = section + 1; i <= now; i++) sections[i].entries++;
    if (next.mode === "planted") section = now;
    peak = Math.max(peak, next.fy);
  };

  while (jumps < maxJumps) {
    let j: Jump;
    if (queue.length) j = queue.shift()!;
    else {
      const p = plan.jumps[k];
      j = { aim: p.aim + gauss(rand) * noise.aim, hold: Math.max(0.01, p.hold + gauss(rand) * noise.hold), air: p.air + gauss(rand) * noise.aim };
    }
    sections[sectionAt(r.fy)].jumps++;
    jumps++;
    const out = jump(r, j);
    let next = out.rig;
    if (!out.ok) next = settle(next);
    land(next, r);
    if (out.bell) return { bell: true, jumps, sections, stuck, peak };
    r = next;
    if (queue.length) continue;
    if (k + 1 <= plan.lands.length && near(r, plan.lands[k])) {
      k++;
      continue;
    }
    let match = -1;
    for (let i = plan.lands.length - 1; i >= 0; i--)
      if (near(r, plan.lands[i])) {
        match = i;
        break;
      }
    if (match >= 0) {
      k = match + 1;
      continue;
    }
    if (r.mode === "air") continue;
    const found = search(r, 60, (n) => n.mode === "planted" && plan.lands.some((l) => near(n, l) && l.y >= r.fy - 0.3));
    const last = found.path[found.path.length - 1]?.to;
    if (!last || !plan.lands.some((l) => near(last, l))) {
      stuck.push({ x: Math.round(r.fx * 10) / 10, y: Math.round(r.fy * 10) / 10 });
      if (stuck.length > 3) return { bell: false, jumps, sections, stuck, peak };
      const below = plan.lands.findIndex((l) => l.y >= r.fy - 0.3);
      r = settle(Object.assign({ ...r }, { mode: "air" as const, x: plan.lands[Math.max(0, below - 1)].x, y: plan.lands[Math.max(0, below - 1)].y + 1.01, vx: 0, vy: 0, a: 0 }));
      k = Math.max(0, below);
      continue;
    }
    queue = found.path.map((p) => p.jump);
  }
  return { bell: false, jumps, sections, stuck, peak };
}
