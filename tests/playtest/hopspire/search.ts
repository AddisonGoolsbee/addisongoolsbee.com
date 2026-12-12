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

export function* jumps(from: Rig): Generator<Jump> {
  if (from.mode === "air") {
    for (const air of AIMS) yield { aim: air, hold: 0, air };
    return;
  }
  for (const aim of AIMS)
    for (const hold of HOLDS) {
      yield { aim, hold, air: aim };
      yield { aim, hold, air: 0 };
      yield { aim, hold, air: -aim };
    }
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

export function search(from: Rig, limit: number, goal: (r: Rig, bell: boolean) => boolean = (_, bell) => bell, log = false, floor = -Infinity): Found {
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
    for (const j of jumps(n.rig)) {
      const land = jump(n.rig, j);
      if (!land.ok) continue;
      const child: Node = { rig: land.rig, key: nodeKey(land.rig), parent: n, via: j, depth: n.depth + 1 };
      if (goal(land.rig, land.bell)) return finish(child, land.bell);
      if (seen.has(child.key) || land.rig.fy < floor) continue;
      seen.set(child.key, child);
      open.push(child);
      if (child.rig.fy > best.rig.fy) best = child;
    }
  }
  return { ...finish(best, false), expanded };
}
