import { terrain, touchesBell } from "../../../src/worlds/arcade/games/hopspire/climb";
import { START } from "../../../src/worlds/arcade/games/hopspire/mountain";
import { createRig, step, STEP, type Rig, type RigEvent } from "../../../src/worlds/arcade/games/hopspire/rig";

export { terrain };

export interface Jump {
  aim: number;
  hold: number;
  air: number;
}

export interface Landing {
  rig: Rig;
  steps: number;
  bell: boolean;
  peak: number;
  ok: boolean;
}

const clone = (r: Rig): Rig => ({ ...r });
const atBell = touchesBell;
const MAX_AIR = 6 / STEP;
const ev: RigEvent[] = [];

export type Run = [number, number, number][];

const put = (record: Run | undefined, aim: number, hold: boolean) => {
  if (!record) return;
  const last = record[record.length - 1];
  if (last && last[0] === aim && last[1] === (hold ? 1 : 0)) last[2]++;
  else record.push([aim, hold ? 1 : 0, 1]);
};

const drive = (r: Rig, aim: number, hold: boolean, record?: Run) => {
  ev.length = 0;
  step(r, { aim, hold }, terrain, ev);
  put(record, aim, hold);
};

export function settle(r: Rig, record?: Run) {
  for (let i = 0; i < MAX_AIR && r.mode !== "planted"; i++) drive(r, 0, true, record);
  return r;
}

export function start(record?: Run) {
  return settle(createRig(START[0], START[1]), record);
}

export function jump(from: Rig, j: Jump, trace?: [number, number][], record?: Run): Landing {
  const r = clone(from);
  let steps = 0;
  let peak = r.y;
  while (r.mode === "planted" && steps < 400) {
    drive(r, j.aim, r.hold + STEP < j.hold, record);
    steps++;
  }
  const bounced = from.mode === "air";
  let airSteps = 0;
  while (airSteps < MAX_AIR) {
    const late = bounced || airSteps * STEP > 0.12;
    drive(r, late ? j.air : j.aim, late, record);
    airSteps++;
    steps++;
    peak = Math.max(peak, r.y);
    if (trace && steps % 6 === 0) trace.push([r.x, r.y]);
    if (atBell(r)) return { rig: r, steps, bell: true, peak, ok: true };
    if (r.mode === "planted") return { rig: r, steps, bell: false, peak, ok: true };
    if (airSteps > 2 && ev.some((e) => e.kind === "hop" && e.mat === "drum")) return { rig: r, steps, bell: false, peak, ok: true };
  }
  return { rig: r, steps, bell: false, peak, ok: false };
}

export const nodeKey = (r: Rig) =>
  r.mode === "air" ? `d${Math.round(r.fx * 4)},${Math.round(r.fy * 4)},${Math.round(r.vx * 2)},${Math.round(r.vy * 2)}` : `${Math.round(r.fx * 2)},${Math.round(r.fy * 2)},${Math.round(r.nx * 4)},${Math.round(r.ny * 4)}`;

const AIMS = Array.from({ length: 41 }, (_, i) => -1.4 + i * 0.07);
const HOLDS = [0.06, 0.14, 0.22, 0.3, 0.38, 0.46, 0.54, 0.62, 0.7, 0.78];

export interface Cell {
  jump: Jump;
  a: number;
  h: number;
  m: number;
}

export function* jumps(from: Rig): Generator<Cell> {
  if (from.mode === "air") {
    for (const [a, air] of AIMS.entries()) yield { jump: { aim: air, hold: 0, air }, a, h: 0, m: 0 };
    return;
  }
  for (const [a, aim] of AIMS.entries())
    for (const [h, hold] of HOLDS.entries()) {
      yield { jump: { aim, hold, air: aim }, a, h, m: 0 };
      yield { jump: { aim, hold, air: 0 }, a, h, m: 1 };
      yield { jump: { aim, hold, air: -aim }, a, h, m: 2 };
    }
}

const cellKey = (a: number, h: number, m: number) => (a * 16 + h) * 4 + m;

export function surface(r: Rig) {
  let best = -1;
  let dist = 0.05;
  for (const id of terrain.near(r.fx - 0.1, r.fy - 0.1, r.fx + 0.1, r.fy + 0.1)) {
    const s = terrain.segs[id];
    if (Math.abs(s.nx - r.nx) > 1e-6 || Math.abs(s.ny - r.ny) > 1e-6) continue;
    const ex = s.bx - s.ax;
    const ey = s.by - s.ay;
    const k = Math.max(0, Math.min(1, ((r.fx - s.ax) * ex + (r.fy - s.ay) * ey) / (ex * ex + ey * ey)));
    const d = Math.hypot(r.fx - s.ax - ex * k, r.fy - s.ay - ey * k);
    if (d < dist) {
      dist = d;
      best = id;
    }
  }
  return best;
}

interface Node {
  rig: Rig;
  key: string;
  parent: Node | null;
  via: Jump | null;
  depth: number;
}

export interface Found {
  path: { from: Rig; jump: Jump; to: Rig }[];
  expanded: number;
  bell: boolean;
  best: number;
}

export function search(from: Rig, limit: number, goal: (r: Rig, bell: boolean) => boolean = (_, bell) => bell, log = false, floor = -Infinity, sturdy = 1): Found {
  const root: Node = { rig: from, key: nodeKey(from), parent: null, via: null, depth: 0 };
  const seen = new Map<string, Node>([[root.key, root]]);
  const open: Node[] = [root];
  let expanded = 0;
  let best = root;
  const finish = (n: Node, bell: boolean): Found => {
    const path: Found["path"] = [];
    for (let at: Node | null = n; at?.parent; at = at.parent) path.unshift({ from: at.parent.rig, jump: at.via!, to: at.rig });
    return { path, expanded, bell, best: n.rig.fy };
  };
  while (open.length && expanded < limit) {
    open.sort((a, b) => b.rig.fy - a.rig.fy || a.depth - b.depth);
    const n = open.shift()!;
    expanded++;
    if (log && expanded % 20 === 0) console.error(`expanded ${expanded} open ${open.length} at ${n.rig.fx.toFixed(1)},${n.rig.fy.toFixed(1)} best ${best.rig.fy.toFixed(1)}`);
    const outcomes = new Map<number, { key: string; land: Landing; cell: Cell }>();
    for (const cell of jumps(n.rig)) {
      const land = jump(n.rig, cell.jump);
      if (land.ok) outcomes.set(cellKey(cell.a, cell.h, cell.m), { key: land.bell ? "bell" : `${surface(land.rig)}`, land, cell });
    }
    for (const o of outcomes.values()) {
      if (sturdy > 1) {
        let score = 0;
        for (let da = -1; da <= 1; da++)
          for (let dh = -1; dh <= 1; dh++) {
            const h = n.rig.mode === "air" ? 0 : Math.min(HOLDS.length - 1, o.cell.h + dh);
            if (outcomes.get(cellKey(o.cell.a + da, h, o.cell.m))?.key === o.key) score++;
          }
        if (score < sturdy) continue;
      }
      const { land, cell } = o;
      const child: Node = { rig: land.rig, key: nodeKey(land.rig), parent: n, via: cell.jump, depth: n.depth + 1 };
      if (goal(land.rig, land.bell)) return finish(child, land.bell);
      if (seen.has(child.key) || land.rig.fy < floor) continue;
      seen.set(child.key, child);
      open.push(child);
      if (child.rig.fy > best.rig.fy) best = child;
    }
  }
  return { ...finish(best, false), expanded };
}
