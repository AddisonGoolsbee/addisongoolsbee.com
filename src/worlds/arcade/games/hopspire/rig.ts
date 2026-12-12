import type { Material, Terrain } from "./terrain";

export const STEP = 1 / 120;
export const GRAVITY = 20;
export const TERMINAL = 28;
export const LEG = 1;
export const SQUASH = 0.3;
export const HOP = 4.6;
export const LAUNCH = 13.5;
export const DRUM = 12.5;
export const FULL = 2 / 2.6;
export const REACH = 1.75;
export const TURN = 7;
export const TURN_GAIN = 16;
export const WALL_HOLD = 0.85;
const STEEP = 0.5;
const APPROACH = 1;
const LEAN_LIMIT = 0.17;
const EPS = 0.002;
const GRIP: Record<Material, number> = { rock: 0.34, ice: 0.975, drum: 0.34 };
const SLIDE: Record<Material, number> = { rock: 0.06, ice: 0.002, drum: 0.06 };

export const PARTS = [
  { at: 0.62, r: 0.22 },
  { at: 0.16, r: 0.26 },
  { at: -0.42, r: 0.09 },
] as const;

export type Mode = "air" | "planted";

export interface Rig {
  x: number;
  y: number;
  a: number;
  vx: number;
  vy: number;
  mode: Mode;
  fx: number;
  fy: number;
  nx: number;
  ny: number;
  mat: Material;
  hold: number;
  squash: number;
}

export interface Input {
  aim: number;
  hold: boolean;
}

export type RigEvent =
  | { kind: "plant"; x: number; y: number; speed: number; mat: Material }
  | { kind: "hop"; x: number; y: number; speed: number; mat: Material; charged: boolean }
  | { kind: "bonk"; speed: number; mat: Material }
  | { kind: "scrape"; speed: number; mat: Material }
  | { kind: "slip"; mat: Material };

export const charge = (hold: number) => Math.min(2, Math.max(0.3, hold * 2.6)) / 2;
export const launchSpeed = (hold: number) => LAUNCH * charge(hold);
export const footX = (r: Rig) => r.x - Math.sin(r.a) * (LEG - r.squash);
export const footY = (r: Rig) => r.y - Math.cos(r.a) * (LEG - r.squash);

export function createRig(x: number, y: number): Rig {
  return { x, y: y + LEG + EPS, a: 0, vx: 0, vy: 0, mode: "air", fx: x, fy: y, nx: 0, ny: 1, mat: "rock", hold: 0, squash: 0 };
}

const turn = (a: number, aim: number) => {
  const want = Math.max(-REACH, Math.min(REACH, aim)) - a;
  const max = TURN * STEP;
  return a + Math.max(-max, Math.min(max, want * TURN_GAIN * STEP));
};

function overlaps(r: Rig, t: Terrain) {
  const ux = Math.sin(r.a);
  const uy = Math.cos(r.a);
  for (const p of PARTS) if (t.push(r.x + ux * p.at, r.y + uy * p.at, p.r)) return true;
  return false;
}

function release(r: Rig, vx: number, vy: number) {
  r.mode = "air";
  r.vx = vx;
  r.vy = vy;
  r.squash = 0;
  r.hold = 0;
  r.x = r.fx + r.nx * EPS + Math.sin(r.a) * LEG;
  r.y = r.fy + r.ny * EPS + Math.cos(r.a) * LEG;
}

function launch(r: Rig, speed: number, ev: RigEvent[], charged: boolean) {
  ev.push({ kind: "hop", x: r.fx, y: r.fy, speed, mat: r.mat, charged });
  release(r, Math.sin(r.a) * speed, Math.cos(r.a) * speed);
}

function planted(r: Rig, input: Input, t: Terrain, ev: RigEvent[]) {
  const prev = r.a;
  r.a = turn(prev, input.aim);
  if (Math.sin(r.a) * r.nx + Math.cos(r.a) * r.ny < LEAN_LIMIT) r.a = prev;
  r.hold += STEP;
  r.squash = SQUASH * Math.min(1, r.hold / FULL);
  const place = () => {
    r.x = r.fx + Math.sin(r.a) * (LEG - r.squash);
    r.y = r.fy + Math.cos(r.a) * (LEG - r.squash);
  };
  place();
  if (r.a !== prev && overlaps(r, t)) {
    r.a = prev;
    place();
  }
  if (!input.hold) return launch(r, launchSpeed(r.hold), ev, true);
  if (r.ny < STEEP && r.hold >= WALL_HOLD) {
    ev.push({ kind: "slip", mat: r.mat });
    release(r, r.nx * 0.6, 0);
  }
}

export const gripLeft = (r: Rig) => (r.mode === "planted" && r.ny < STEEP ? Math.max(0, WALL_HOLD - r.hold) : null);

function body(r: Rig, t: Terrain, ev: RigEvent[]) {
  const ux = Math.sin(r.a);
  const uy = Math.cos(r.a);
  for (let pass = 0; pass < 2; pass++) {
    let hit = false;
    for (const p of PARTS) {
      const push = t.push(r.x + ux * p.at, r.y + uy * p.at, p.r);
      if (!push) continue;
      hit = true;
      r.x += push.nx * push.depth;
      r.y += push.ny * push.depth;
      const vn = r.vx * push.nx + r.vy * push.ny;
      if (vn >= 0) continue;
      const tx = r.vx - vn * push.nx;
      const ty = r.vy - vn * push.ny;
      const bounce = Math.abs(push.ny) < 0.6 ? 0.45 : 0.15;
      const keep = 1 - SLIDE[push.mat];
      r.vx = tx * keep - vn * bounce * push.nx;
      r.vy = ty * keep - vn * bounce * push.ny;
      if (-vn > 2.5) ev.push({ kind: "bonk", speed: -vn, mat: push.mat });
    }
    if (!hit) break;
  }
}

function air(r: Rig, input: Input, t: Terrain, ev: RigEvent[]) {
  const fx0 = r.x - Math.sin(r.a) * LEG;
  const fy0 = r.y - Math.cos(r.a) * LEG;
  r.a = turn(r.a, input.aim);
  r.vy = Math.max(-TERMINAL, r.vy - GRAVITY * STEP);
  r.x += r.vx * STEP;
  r.y += r.vy * STEP;
  const ux = Math.sin(r.a);
  const uy = Math.cos(r.a);
  const fx1 = r.x - ux * LEG;
  const fy1 = r.y - uy * LEG;
  const hit = t.sweep(fx0, fy0, fx1, fy1);
  if (hit) {
    const s = hit.seg;
    const px = fx0 + (fx1 - fx0) * hit.t;
    const py = fy0 + (fy1 - fy0) * hit.t;
    const grip = ux * s.nx + uy * s.ny;
    const speed = Math.hypot(r.vx, r.vy);
    const approach = r.vx * s.nx + r.vy * s.ny;
    if (grip >= GRIP[s.mat] && (s.ny >= STEEP || approach < -APPROACH)) {
      r.fx = px;
      r.fy = py;
      r.nx = s.nx;
      r.ny = s.ny;
      r.mat = s.mat;
      if (s.mat === "drum") return launch(r, DRUM, ev, false);
      if (!input.hold) return launch(r, HOP, ev, false);
      ev.push({ kind: "plant", x: px, y: py, speed, mat: s.mat });
      r.mode = "planted";
      r.vx = 0;
      r.vy = 0;
      r.hold = 0;
      r.squash = 0;
      r.x = px + ux * LEG;
      r.y = py + uy * LEG;
      return;
    }
    const depth = (fx1 - px) * s.nx + (fy1 - py) * s.ny - EPS;
    r.x -= s.nx * depth;
    r.y -= s.ny * depth;
    const vn = r.vx * s.nx + r.vy * s.ny;
    if (vn < 0) {
      const keep = 1 - SLIDE[s.mat];
      r.vx = (r.vx - vn * s.nx) * keep - vn * 0.2 * s.nx;
      r.vy = (r.vy - vn * s.ny) * keep - vn * 0.2 * s.ny;
      if (-vn > 2) ev.push({ kind: "scrape", speed: -vn, mat: s.mat });
    }
  }
  body(r, t, ev);
}

export function step(r: Rig, input: Input, t: Terrain, ev: RigEvent[]) {
  if (r.mode === "planted") planted(r, input, t, ev);
  else air(r, input, t, ev);
}
