import { arena, CELL, COLS, CRYSTAL, FLOOR, H, index, ROWS, W, WALL, type Arena } from "./arenas";
import { KINDS, type Kind, type KindId } from "./kinds";
import { clamp, lerpAngle, mulberry32, TAU } from "./rng";

export interface Tank {
  id: number;
  kind: Kind;
  player: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  body: number;
  turret: number;
  aim: number;
  alive: boolean;
  cool: number;
  fireT: number;
  mineT: number;
  moveDir: number;
  moveT: number;
  wantFire: boolean;
  mines: number;
  guard: number;
  seen: number;
  tread: { x: number; y: number };
}

export interface Shell {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  owner: Tank;
  bounces: number;
  age: number;
  rocket: boolean;
  trail: number[];
}

export interface Mine {
  x: number;
  y: number;
  t: number;
  owner: Tank;
  armed: number;
}

export type Event =
  | { type: "fire"; x: number; y: number; a: number; rocket: boolean; player: boolean; tank: number }
  | { type: "bounce"; x: number; y: number }
  | { type: "clash"; x: number; y: number }
  | { type: "fizzle"; x: number; y: number; rocket: boolean }
  | { type: "break"; c: number; r: number }
  | { type: "boom"; x: number; y: number }
  | { type: "pop"; x: number; y: number; color: string; player: boolean; kind: KindId }
  | { type: "mine"; x: number; y: number }
  | { type: "tread"; x0: number; y0: number; x1: number; y1: number; body: number }
  | { type: "clear" }
  | { type: "dead" };

export interface Input {
  mx: number;
  my: number;
  aim: number | null;
  fire: boolean;
  mine: boolean;
}

export interface World {
  arena: Arena;
  level: number;
  grid: Uint8Array;
  tanks: Tank[];
  player: Tank;
  shells: Shell[];
  mines: Mine[];
  events: Event[];
  rand: () => number;
  freeze: number;
  budget: number;
  flow: Int16Array;
  flowT: number;
  time: number;
  over: null | "clear" | "dead";
  kills: number;
  seq: number;
}

export const STEP = 1 / 60;
export const MINE_RADIUS = 58;

export const cellAt = (c: number, r: number) => ({ x: c * CELL + CELL / 2, y: r * CELL + CELL / 2 });

export function cell(w: World, c: number, r: number) {
  if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return WALL;
  return w.grid[index(c, r)];
}

export const blocksTank = (w: World, c: number, r: number) => cell(w, c, r) !== FLOOR;
export const blocksShell = (w: World, c: number, r: number) => {
  const v = cell(w, c, r);
  return v === WALL || v === CRYSTAL;
};
export const shellSolidAt = (w: World, x: number, y: number) => blocksShell(w, Math.floor(x / CELL), Math.floor(y / CELL));

export function circleHitsWall(w: World, x: number, y: number, rad: number) {
  const c0 = Math.floor((x - rad) / CELL);
  const c1 = Math.floor((x + rad) / CELL);
  const r0 = Math.floor((y - rad) / CELL);
  const r1 = Math.floor((y + rad) / CELL);
  for (let r = r0; r <= r1; r++)
    for (let c = c0; c <= c1; c++) {
      if (!blocksTank(w, c, r)) continue;
      const nx = clamp(x, c * CELL, c * CELL + CELL);
      const ny = clamp(y, r * CELL, r * CELL + CELL);
      const dx = x - nx;
      const dy = y - ny;
      if (dx * dx + dy * dy < rad * rad) return true;
    }
  return false;
}

function makeTank(w: World, kind: Kind, x: number, y: number, player: boolean): Tank {
  const r = w.rand;
  return {
    id: ++w.seq,
    kind,
    player,
    x,
    y,
    vx: 0,
    vy: 0,
    r: 15,
    body: player ? 0 : Math.PI,
    turret: player ? 0 : Math.PI,
    aim: 0,
    alive: true,
    cool: 0.1 + r() * 0.5,
    fireT: 0.1 + r() * 0.4,
    mineT: 2 + r() * 2,
    moveDir: r() * TAU,
    moveT: 0.4 + r() * 1.1,
    wantFire: false,
    mines: kind.mines,
    guard: 0,
    seen: 0,
    tread: { x, y },
  };
}

export function createWorld(level: number, seed: number, freeze = 1.2): World {
  const a = arena(level);
  const w = {
    arena: a,
    level,
    grid: a.grid,
    tanks: [],
    shells: [],
    mines: [],
    events: [],
    rand: mulberry32(seed),
    freeze,
    budget: 1,
    flow: new Int16Array(COLS * ROWS),
    flowT: 0,
    time: 0,
    over: null,
    kills: 0,
    seq: 0,
  } as unknown as World;
  const s = cellAt(a.start.c, a.start.r);
  w.player = makeTank(w, KINDS.you, s.x, s.y, true);
  w.tanks.push(w.player);
  for (const f of a.foes) {
    const p = cellAt(f.c, f.r);
    const t = makeTank(w, KINDS[f.kind], p.x, p.y, false);
    t.body = t.turret = Math.atan2(s.y - p.y, s.x - p.x);
    w.tanks.push(t);
  }
  return w;
}

export function tryMove(w: World, t: Tank, dx: number, dy: number) {
  const ox = t.x;
  const oy = t.y;
  t.x += dx;
  if (circleHitsWall(w, t.x, t.y, t.r)) t.x = ox;
  t.y += dy;
  if (circleHitsWall(w, t.x, t.y, t.r)) t.y = oy;
  for (const o of w.tanks) {
    if (o === t || !o.alive) continue;
    const ddx = t.x - o.x;
    const ddy = t.y - o.y;
    const min = t.r + o.r;
    const d2 = ddx * ddx + ddy * ddy;
    if (d2 >= min * min) continue;
    const dist = Math.sqrt(d2);
    if (dist > 0) {
      const push = ((min - dist) / dist) * 0.5;
      t.x += ddx * push;
      t.y += ddy * push;
      if (circleHitsWall(w, t.x, t.y, t.r)) {
        t.x -= ddx * push;
        t.y -= ddy * push;
      }
    }
  }
}

export const liveShells = (w: World, t: Tank) => w.shells.reduce((n, s) => n + (s.owner === t ? 1 : 0), 0);

export function shoot(w: World, t: Tank) {
  if (!t.alive || t.cool > 0 || liveShells(w, t) >= t.kind.live) return false;
  const a = t.turret;
  const sp = t.kind.shell;
  const x = t.x + Math.cos(a) * 22;
  const y = t.y + Math.sin(a) * 22;
  if (shellSolidAt(w, x, y)) {
    t.cool = t.kind.fire;
    w.events.push({ type: "fizzle", x, y, rocket: false });
    return false;
  }
  w.shells.push({
    id: ++w.seq,
    x,
    y,
    vx: Math.cos(a) * sp,
    vy: Math.sin(a) * sp,
    r: t.kind.rocket ? 5 : 4,
    owner: t,
    bounces: t.kind.bounces,
    age: 0,
    rocket: t.kind.rocket,
    trail: [],
  });
  t.cool = t.kind.fire;
  if (t.kind.cloak) t.seen = 0.8;
  w.events.push({ type: "fire", x, y, a, rocket: t.kind.rocket, player: t.player, tank: t.id });
  return true;
}

export function dropMine(w: World, t: Tank) {
  if (t.mines <= 0 || !t.alive) return false;
  if (w.mines.some((m) => Math.hypot(m.x - t.x, m.y - t.y) < 24)) return false;
  t.mines--;
  w.mines.push({ x: t.x, y: t.y, t: 3.2, owner: t, armed: 0.5 });
  if (t.kind.cloak) t.seen = 0.5;
  w.events.push({ type: "mine", x: t.x, y: t.y });
  return true;
}

function breakCell(w: World, c: number, r: number) {
  w.grid[index(c, r)] = FLOOR;
  w.events.push({ type: "break", c, r });
}

export function killTank(w: World, t: Tank) {
  if (!t.alive || t.guard > 0) return;
  t.alive = false;
  w.events.push({ type: "pop", x: t.x, y: t.y, color: t.kind.color, player: t.player, kind: t.kind.id });
  if (!t.player) w.kills++;
}

function boom(w: World, x: number, y: number) {
  w.events.push({ type: "boom", x, y });
  for (let r = 1; r < ROWS - 1; r++)
    for (let c = 1; c < COLS - 1; c++) {
      if (w.grid[index(c, r)] !== CRYSTAL) continue;
      if (Math.hypot(c * CELL + CELL / 2 - x, r * CELL + CELL / 2 - y) < MINE_RADIUS + 14) breakCell(w, c, r);
    }
  for (const t of w.tanks) if (t.alive && Math.hypot(t.x - x, t.y - y) < MINE_RADIUS) killTank(w, t);
  for (const m of w.mines) if (m.t > 0.05 && Math.hypot(m.x - x, m.y - y) < MINE_RADIUS) m.t = Math.min(m.t, 0.06);
}

export function drive(w: World, t: Tank, inp: Input, dt: number) {
  const len = Math.hypot(inp.mx, inp.my);
  if (len > 0.05) {
    const sp = t.kind.speed * dt * 60 * Math.min(1, len);
    const ux = inp.mx / len;
    const uy = inp.my / len;
    tryMove(w, t, ux * sp, uy * sp);
    t.body = lerpAngle(t.body, Math.atan2(uy, ux), 0.22);
  }
  if (inp.aim !== null) t.turret = lerpAngle(t.turret, inp.aim, t.kind.turn);
  if (inp.fire) shoot(w, t);
  if (inp.mine) dropMine(w, t);
}

export function stepShells(w: World, dt: number) {
  const step = dt * 60;
  for (let i = w.shells.length - 1; i >= 0; i--) {
    const b = w.shells[i];
    b.age += dt;
    b.trail.push(b.x, b.y);
    if (b.trail.length > (b.rocket ? 28 : 18)) b.trail.splice(0, 2);
    const sub = Math.ceil((Math.hypot(b.vx, b.vy) * step) / 5);
    let dead = false;
    for (let s = 0; s < sub && !dead; s++) {
      const vx = (b.vx * step) / sub;
      const vy = (b.vy * step) / sub;
      let nx = b.x + vx;
      let ny = b.y + vy;
      let hit = false;
      let broke = false;
      const cx = Math.floor(nx / CELL);
      const cy = Math.floor(b.y / CELL);
      if (blocksShell(w, cx, cy)) {
        if (cell(w, cx, cy) === CRYSTAL && cx > 0 && cx < COLS - 1) {
          breakCell(w, cx, cy);
          broke = true;
        }
        b.vx = -b.vx;
        nx = b.x;
        hit = true;
      }
      const dx2 = Math.floor(b.x / CELL);
      const dy2 = Math.floor(ny / CELL);
      if (blocksShell(w, dx2, dy2)) {
        if (cell(w, dx2, dy2) === CRYSTAL && dy2 > 0 && dy2 < ROWS - 1) {
          breakCell(w, dx2, dy2);
          broke = true;
        }
        b.vy = -b.vy;
        ny = b.y;
        hit = true;
      }
      b.x = nx;
      b.y = ny;
      if (hit) {
        if (broke || b.bounces <= 0) dead = true;
        else {
          b.bounces--;
          w.events.push({ type: "bounce", x: b.x, y: b.y });
        }
      }
      if (b.x < -20 || b.x > W + 20 || b.y < -20 || b.y > H + 20) dead = true;
      for (const t of w.tanks) {
        if (!t.alive || dead) continue;
        if (t === b.owner && b.age < 0.22) continue;
        const dx = t.x - b.x;
        const dy = t.y - b.y;
        const rr = t.r + b.r;
        if (dx * dx + dy * dy < rr * rr) {
          killTank(w, t);
          dead = true;
        }
      }
      for (const m of w.mines) {
        if (dead) continue;
        const dx = m.x - b.x;
        const dy = m.y - b.y;
        if (dx * dx + dy * dy < 144) {
          m.t = Math.min(m.t, 0.05);
          dead = true;
        }
      }
    }
    if (!dead)
      for (let j = i - 1; j >= 0; j--) {
        const o = w.shells[j];
        const bdx = o.x - b.x;
        const bdy = o.y - b.y;
        const brr = b.r + o.r + 2;
        if (bdx * bdx + bdy * bdy < brr * brr) {
          w.events.push({ type: "clash", x: (b.x + o.x) / 2, y: (b.y + o.y) / 2 });
          w.shells.splice(j, 1);
          i--;
          dead = true;
          break;
        }
      }
    if (dead) {
      w.events.push({ type: "fizzle", x: b.x, y: b.y, rocket: b.rocket });
      w.shells.splice(i, 1);
    }
  }
}

export function stepMines(w: World, dt: number) {
  for (let i = w.mines.length - 1; i >= 0; i--) {
    const m = w.mines[i];
    m.t -= dt;
    if (m.armed > 0) m.armed -= dt;
    if (m.armed <= 0 && m.t > 0.4)
      for (const t of w.tanks)
        if (t.alive && t !== m.owner && Math.hypot(t.x - m.x, t.y - m.y) < 26) {
          m.t = 0.35;
          break;
        }
    if (m.t <= 0) {
      w.mines.splice(i, 1);
      m.owner.mines = Math.min(m.owner.kind.mines, m.owner.mines + 1);
      boom(w, m.x, m.y);
    }
  }
}

export function stampTread(w: World, t: Tank) {
  const d = Math.hypot(t.x - t.tread.x, t.y - t.tread.y);
  if (d <= 6) return;
  w.events.push({ type: "tread", x0: t.tread.x, y0: t.tread.y, x1: t.x, y1: t.y, body: t.body });
  t.tread = { x: t.x, y: t.y };
}
