import { CELL, COLS, FLOOR, H, index, ROWS, W } from "./arenas";
import { angDiff, lerpAngle, TAU } from "./rng";
import { cellAt, dropMine, shellSolidAt, shoot, tryMove, type Tank, type World } from "./world";

const friends = (a: Tank, b: Tank) => a.player === b.player;

export function losClear(w: World, x1: number, y1: number, x2: number, y2: number, shooter: Tank) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const steps = Math.ceil(Math.sqrt(dx * dx + dy * dy) / 10);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const px = x1 + dx * t;
    const py = y1 + dy * t;
    if (shellSolidAt(w, px, py)) return false;
    for (const o of w.tanks) {
      if (o === shooter || !o.alive || !friends(o, shooter)) continue;
      const ox = o.x - px;
      const oy = o.y - py;
      const rr = o.r * 0.9;
      if (ox * ox + oy * oy < rr * rr) return false;
    }
  }
  return true;
}

export function pathHits(w: World, x: number, y: number, ang: number, bounces: number, target: Tank, shooter: Tank) {
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  let px = x + ca * 20;
  let py = y + sa * 20;
  if (shellSolidAt(w, px, py)) return false;
  let vx = ca * 11;
  let vy = sa * 11;
  let b = bounces;
  let bounced = false;
  for (let i = 0; i < 110; i++) {
    let nx = px + vx;
    let ny = py + vy;
    let hit = false;
    if (shellSolidAt(w, nx, py)) {
      vx = -vx;
      nx = px;
      hit = true;
    }
    if (shellSolidAt(w, px, ny)) {
      vy = -vy;
      ny = py;
      hit = true;
    }
    if (hit) {
      if (b <= 0) return false;
      b--;
      bounced = true;
    }
    px = nx;
    py = ny;
    if (px < 0 || px > W || py < 0 || py > H) return false;
    const tdx = px - target.x;
    const tdy = py - target.y;
    if (tdx * tdx + tdy * tdy < 484) return true;
    for (const o of w.tanks) {
      if (!o.alive || o === target) continue;
      if (o === shooter && !bounced) continue;
      const dx = px - o.x;
      const dy = py - o.y;
      const rr = o.r + 6;
      if (dx * dx + dy * dy < rr * rr) return !friends(o, shooter) && o !== shooter;
    }
  }
  return false;
}

export function findBounceShot(w: World, t: Tank, target: Tank, n = 24) {
  if (w.budget <= 0) return null;
  w.budget--;
  const off = w.rand() * TAU;
  for (let i = 0; i < n; i++) {
    const a = off + (i / n) * TAU;
    if (pathHits(w, t.x, t.y, a, t.kind.bounces, target, t)) return a;
  }
  return null;
}

export function dangerDodge(w: World, t: Tank) {
  let dx = 0;
  let dy = 0;
  for (const b of w.shells) {
    if (b.owner === t && b.bounces === b.owner.kind.bounces) continue;
    const rx = t.x - b.x;
    const ry = t.y - b.y;
    const d2 = rx * rx + ry * ry;
    if (d2 > 57600 || d2 < 1) continue;
    const bl = Math.hypot(b.vx, b.vy) || 1;
    const dot = (rx * b.vx + ry * b.vy) / bl;
    if (dot < 0) continue;
    const perp = rx * (-b.vy / bl) + ry * (b.vx / bl);
    if (Math.abs(perp) < 34) {
      const side = perp >= 0 ? 1 : -1;
      dx += (-b.vy / bl) * side;
      dy += (b.vx / bl) * side;
    }
  }
  for (const m of w.mines) {
    const d = Math.hypot(t.x - m.x, t.y - m.y);
    if (d < 84 && d > 1) {
      dx += (t.x - m.x) / d;
      dy += (t.y - m.y) / d;
    }
  }
  return dx || dy ? Math.atan2(dy, dx) : null;
}

export function buildFlow(w: World, from: Tank) {
  const flow = w.flow;
  flow.fill(-1);
  const sc = Math.floor(from.x / CELL);
  const sr = Math.floor(from.y / CELL);
  const queue = [index(sc, sr)];
  flow[queue[0]] = 0;
  for (let q = 0; q < queue.length; q++) {
    const k = queue[q];
    const c = k % COLS;
    const r = (k - c) / COLS;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
      const nk = index(nc, nr);
      if (flow[nk] >= 0 || w.grid[nk] !== FLOOR) continue;
      flow[nk] = flow[k] + 1;
      queue.push(nk);
    }
  }
}

export function downhill(flow: Int16Array, t: Tank) {
  const c = Math.floor(t.x / CELL);
  const r = Math.floor(t.y / CELL);
  const here = flow[index(c, r)];
  if (here < 0) return null;
  let best = here;
  let to: { c: number; r: number } | null = null;
  for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const v = flow[index(c + dc, r + dr)];
    if (v >= 0 && v < best) {
      best = v;
      to = { c: c + dc, r: r + dr };
    }
  }
  if (!to) return null;
  const p = cellAt(to.c, to.r);
  return Math.atan2(p.y - t.y, p.x - t.x);
}

function wander(w: World, t: Tank, target: Tank | null, dt: number) {
  t.moveT -= dt;
  if (t.moveT > 0) return;
  if (target && w.rand() < 0.4) t.moveDir = Math.atan2(target.y - t.y, target.x - t.x) + (w.rand() - 0.5) * 3.2;
  else t.moveDir = w.rand() * TAU;
  t.moveT = 0.5 + w.rand() * 1.2;
}

function lead(t: Tank, target: Tank) {
  const d = Math.hypot(target.x - t.x, target.y - t.y);
  const time = d / (t.kind.shell * 60);
  return Math.atan2(target.y + target.vy * time - t.y, target.x + target.vx * time - t.x);
}

export function updateAI(w: World, t: Tank, dt: number) {
  const target = w.player.alive ? w.player : null;
  const k = t.kind;
  if (k.speed > 0) {
    const dodge = dangerDodge(w, t);
    if (dodge !== null) {
      t.moveDir = dodge;
      t.moveT = Math.max(t.moveT, 0.25);
    } else if (k.move === "hunt" && target) {
      const near = Math.hypot(target.x - t.x, target.y - t.y) < 150 && losClear(w, t.x, t.y, target.x, target.y, t);
      const dir = near ? null : downhill(w.flow, t);
      if (dir === null) wander(w, t, target, dt);
      else t.moveDir = dir;
    } else wander(w, t, target, dt);
    const sp = k.speed * dt * 60;
    const ox = t.x;
    const oy = t.y;
    tryMove(w, t, Math.cos(t.moveDir) * sp, Math.sin(t.moveDir) * sp);
    if (Math.hypot(t.x - ox, t.y - oy) < sp * 0.4) {
      t.moveDir += (1 + w.rand() * 1.6) * (w.rand() < 0.5 ? -1 : 1);
      t.moveT = 0.35 + w.rand() * 0.75;
    }
    t.body = lerpAngle(t.body, t.moveDir, 0.14);
  }
  if (k.mines > 0 && t.mines > 0) {
    t.mineT -= dt;
    if (t.mineT <= 0) {
      const reach = k.id === "sower" ? 360 : 260;
      t.mineT = k.id === "sower" ? 2.5 + w.rand() * 3 : 4 + w.rand() * 5;
      if (target && Math.hypot(target.x - t.x, target.y - t.y) < reach) dropMine(w, t);
    }
  }
  t.fireT -= dt;
  if (t.fireT <= 0 && target) {
    t.fireT = 0.22;
    let ang: number | null = null;
    if (losClear(w, t.x, t.y, target.x, target.y, t)) ang = k.smart === 2 ? lead(t, target) : Math.atan2(target.y - t.y, target.x - t.x);
    else if (k.smart > 0 && k.bounces > 0) ang = findBounceShot(w, t, target);
    if (ang !== null) {
      t.aim = ang + (w.rand() - 0.5) * 2 * k.jitter;
      t.wantFire = true;
    } else t.wantFire = false;
  }
  if (t.wantFire) {
    t.turret = lerpAngle(t.turret, t.aim, k.turn);
    if (angDiff(t.turret, t.aim) < 0.1 && t.cool <= 0) {
      shoot(w, t);
      t.wantFire = false;
    }
  } else if (target) t.turret = lerpAngle(t.turret, Math.atan2(target.y - t.y, target.x - t.x), k.turn * 0.4);
}
