import { CELL, COLS, CRYSTAL, FLOOR, index, ROWS } from "./arenas";
import { dangerDodge, losClear, pathHits } from "./ai";
import { angDiff, TAU } from "./rng";
import { cellAt, type Input, type Tank, type World } from "./world";

export interface Bot {
  flow: Int16Array;
  flowT: number;
  thinkT: number;
  aim: number | null;
  dig: number | null;
  goal: Tank | null;
}

export const createBot = (): Bot => ({ flow: new Int16Array(COLS * ROWS), flowT: 0, thinkT: 0, aim: null, dig: null, goal: null });

function fill(w: World, flow: Int16Array, t: Tank) {
  flow.fill(-1);
  const start = index(Math.floor(t.x / CELL), Math.floor(t.y / CELL));
  const queue = [start];
  flow[start] = 0;
  for (let q = 0; q < queue.length; q++) {
    const k = queue[q];
    const c = k % COLS;
    const r = (k - c) / COLS;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 1 || nr < 1 || nc >= COLS - 1 || nr >= ROWS - 1) continue;
      const nk = index(nc, nr);
      const v = w.grid[nk];
      if (flow[nk] >= 0 || (v !== FLOOR && v !== CRYSTAL)) continue;
      flow[nk] = flow[k] + 1;
      queue.push(nk);
    }
  }
}

function shotAt(w: World, me: Tank, foe: Tank) {
  if (losClear(w, me.x, me.y, foe.x, foe.y, me)) {
    const d = Math.hypot(foe.x - me.x, foe.y - me.y);
    const time = d / (me.kind.shell * 60);
    return Math.atan2(foe.y + foe.vy * time - me.y, foe.x + foe.vx * time - me.x);
  }
  const n = 64;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    if (pathHits(w, me.x, me.y, a, me.kind.bounces, foe, me)) return a;
  }
  return null;
}

export function botInput(w: World, bot: Bot, dt: number): Input {
  const me = w.player;
  const input: Input = { mx: 0, my: 0, aim: null, fire: false, mine: false };
  if (!me.alive || w.freeze > 0 || w.over) return input;
  const foes = w.tanks.filter((t) => t.alive && !t.player).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y));
  if (!foes.length) return input;
  bot.thinkT -= dt;
  if (bot.thinkT <= 0) {
    bot.thinkT = 0.1;
    bot.aim = null;
    for (const foe of foes) {
      const a = shotAt(w, me, foe);
      if (a !== null) {
        bot.aim = a;
        break;
      }
    }
  }
  bot.flowT -= dt;
  if (bot.flowT <= 0 || !bot.goal?.alive) {
    bot.goal = foes.find((f) => (fill(w, bot.flow, f), bot.flow[index(Math.floor(me.x / CELL), Math.floor(me.y / CELL))] >= 0)) ?? null;
    if (bot.goal) fill(w, bot.flow, bot.goal);
    bot.flowT = 0.4;
  }
  bot.dig = null;
  let move: number | null = dangerDodge(w, me);
  if (move === null && bot.aim === null && bot.goal) {
    const c = Math.floor(me.x / CELL);
    const r = Math.floor(me.y / CELL);
    let best = bot.flow[index(c, r)];
    let to: { c: number; r: number } | null = null;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const v = bot.flow[index(c + dc, r + dr)];
      if (v >= 0 && v < best) {
        best = v;
        to = { c: c + dc, r: r + dr };
      }
    }
    if (to) {
      const p = cellAt(to.c, to.r);
      const a = Math.atan2(p.y - me.y, p.x - me.x);
      if (w.grid[index(to.c, to.r)] === CRYSTAL) bot.dig = a;
      else move = a;
    }
  }
  if (move === null && bot.aim !== null && foes[0] && Math.hypot(foes[0].x - me.x, foes[0].y - me.y) < 110)
    move = Math.atan2(me.y - foes[0].y, me.x - foes[0].x);
  if (move !== null) {
    input.mx = Math.cos(move);
    input.my = Math.sin(move);
  }
  const aim = bot.aim ?? bot.dig;
  if (aim !== null) {
    input.aim = aim;
    input.fire = angDiff(me.turret, aim) < 0.05;
  }
  return input;
}
