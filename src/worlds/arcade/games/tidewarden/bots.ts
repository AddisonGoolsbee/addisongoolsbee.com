import { IDLE, len, type Input, type Sim } from "./sim";

export type Skill = "random" | "competent" | "perfect";

export interface Bot {
  input(s: Sim): Input;
}

const TUNE = {
  random: { think: 0.5 },
  competent: { think: 0.35, aimNoise: 0.3, look: 0, wall: 70, dodge: 40, greed: 0.5, bombAt: 0, sense: 0.65, beacon: 0.6 },
  perfect: { think: 0.1, aimNoise: 0.05, look: 1, wall: 110, dodge: 90, greed: 1, bombAt: 2, sense: 1, beacon: 1 },
};

export function createBot(skill: Skill, rnd: () => number): Bot {
  let next = 0;
  let held: Input = { ...IDLE };
  if (skill === "random") {
    return {
      input(s) {
        if (s.t >= next) {
          next = s.t + TUNE.random.think;
          const a = rnd() * Math.PI * 2;
          const b = rnd() * Math.PI * 2;
          held = { mx: Math.cos(a), my: Math.sin(a), ax: Math.cos(b), ay: Math.sin(b), fire: rnd() < 0.6, bomb: rnd() < 0.03 };
        }
        return held;
      },
    };
  }
  const k = TUNE[skill];
  return {
    input(s) {
      if (s.t < next) return { ...held, bomb: false };
      next = s.t + k.think;
      const p = s.player;
      let fx = 0;
      let fy = 0;
      let threat = 0;
      let target = null as null | { x: number; y: number; vx: number; vy: number; d: number };
      for (const f of s.foes) {
        const dx = p.x - f.x;
        const dy = p.y - f.y;
        const d = len(dx, dy) || 1;
        const reach = ((f.kind === "darter" ? 170 : f.kind === "hunter" ? 150 : 120) + f.r) * k.sense;
        if (f.wake <= 0 && d < reach) {
          const w = ((reach - d) / reach) * (f.kind === "warden" ? 2 : 1.4);
          fx += (dx / d) * w;
          fy += (dy / d) * w;
          if (d < 80) threat++;
        }
        if (f.wake <= 0 && (!target || d < target.d)) target = { x: f.x, y: f.y, vx: f.vx, vy: f.vy, d };
      }
      for (const b of s.bolts) {
        const dx = p.x - b.x;
        const dy = p.y - b.y;
        const d = len(dx, dy) || 1;
        if (d > k.dodge * 1.6) continue;
        const closing = -(dx * b.vx + dy * b.vy) / d;
        if (closing <= 0) continue;
        const bl = len(b.vx, b.vy) || 1;
        const side = (dx * b.vy - dy * b.vx) / bl;
        const sx = (-b.vy / bl) * Math.sign(side || 1);
        const sy = (b.vx / bl) * Math.sign(side || 1);
        const w = (k.dodge * 1.6 - d) / (k.dodge * 1.6);
        fx += sx * w * 2.2;
        fy += sy * w * 2.2;
        if (d < 50) threat++;
      }
      for (const m of s.mines) {
        const dx = p.x - m.x;
        const dy = p.y - m.y;
        const d = len(dx, dy) || 1;
        if (d < m.r + 40) {
          fx += (dx / d) * 3;
          fy += (dy / d) * 3;
        }
      }
      for (const r of s.rocks) {
        const dx = p.x - r.x;
        const dy = p.y - r.y;
        const d = len(dx, dy) || 1;
        if (d < r.r + 40) {
          fx += (dx / d) * 1.5;
          fy += (dy / d) * 1.5;
        }
      }
      if (s.beacon && threat === 0) {
        const dx = s.beacon.x - p.x;
        const dy = s.beacon.y - p.y;
        const d = len(dx, dy) || 1;
        const w = d < 40 ? 0 : k.beacon;
        fx += (dx / d) * w;
        fy += (dy / d) * w;
      }
      const wall = k.wall;
      if (p.x < wall) fx += (wall - p.x) / wall;
      if (p.x > s.w - wall) fx -= (p.x - (s.w - wall)) / wall;
      if (p.y < wall) fy += (wall - p.y) / wall;
      if (p.y > s.h - wall) fy -= (p.y - (s.h - wall)) / wall;
      fx += ((s.w / 2 - p.x) / s.w) * 0.5;
      fy += ((s.h / 2 - p.y) / s.h) * 0.5;
      for (const pk of s.pickups) {
        const dx = pk.x - p.x;
        const dy = pk.y - p.y;
        const d = len(dx, dy) || 1;
        const reach = pk.kind === "shard" ? 120 : 260;
        if (d < reach) {
          const w = pk.kind === "shard" ? 0.35 : 0.8;
          fx += (dx / d) * k.greed * w;
          fy += (dy / d) * k.greed * w;
        }
      }
      const mag = len(fx, fy);
      const mx = mag > 0.2 ? fx / mag : Math.cos(s.t * 0.9);
      const my = mag > 0.2 ? fy / mag : Math.sin(s.t * 0.9);
      let ax = held.ax;
      let ay = held.ay;
      if (target) {
        const lead = k.look ? target.d / 650 : 0;
        const tx = target.x + target.vx * lead - p.x;
        const ty = target.y + target.vy * lead - p.y;
        const a = Math.atan2(ty, tx) + (rnd() - 0.5) * 2 * k.aimNoise;
        ax = Math.cos(a);
        ay = Math.sin(a);
      }
      const bomb = p.bombs > 0 && threat >= 2 && p.hull <= k.bombAt + 1 && p.invuln <= 0;
      held = { mx, my, ax, ay, fire: true, bomb };
      return held;
    },
  };
}
