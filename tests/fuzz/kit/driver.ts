import { Vector3 } from "three";
import type { Body, World } from "../../../src/engine/physics3d";
import { REACH } from "../../../src/engine/reach";
import { forget, storageLog, watchStorage } from "./capture";
import { pocket } from "../../../src/pocket";
import type { Target } from "../../../src/engine/interact";

export const DT = 1 / 60;
export const SEEDS = Number(process.env.FUZZ_SEEDS ?? 0);
export const FRAMES = Number(process.env.FUZZ_FRAMES ?? 0);

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Seg {
  n: number;
  keys: string[];
  dx: number;
  dy: number;
  jump: "" | "tap" | "hold";
  use: boolean;
  act: string;
}

export interface Snapshot {
  place: string;
  world: World;
  body: Body;
  legs: Body | null;
  feet: Vector3;
}

export interface Probe {
  tick(dt: number, pick: boolean): void;
  key(code: string, down: boolean): void;
  look(dx: number, dy: number): void;
  use(): void;
  act(name: string): void;
  state(): Snapshot | null;
  done?(): boolean;
  aim?(yaw: number, pitch: number): void;
  view?(): { yaw: number; pitch: number };
  targets?(): Target[];
  hovered?(): Target | null;
  status?(): Record<string, string>;
  mouse?(kind: "down" | "up" | "move", dx?: number, dy?: number): void;
  dispose(): void;
}

export interface Limits {
  rise: number;
  fall: number;
  embedded: number;
  speed: number;
  reach: number;
}

export interface PlaceSpec {
  id: string;
  open(seed: number): Probe;
  inside(feet: Vector3, place: string): boolean;
  actions?: string[];
  limits?: Partial<Limits>;
  frames?: number;
}

export const LIMITS: Limits = { rise: 4, fall: 8, embedded: 0.5, speed: 61, reach: REACH + 1.5 };

const MOVES = [["KeyW"], ["KeyS"], ["KeyA"], ["KeyD"], ["KeyW", "KeyA"], ["KeyW", "KeyD"], ["KeyS", "KeyA"], ["KeyS", "KeyD"], []];
const MODS = ["ShiftLeft", "KeyC"];

export function program(seed: number, frames: number, actions: string[] = []): Seg[] {
  const r = rng(seed);
  const segs: Seg[] = [];
  let total = 0;
  while (total < frames) {
    const n = 1 + Math.floor(r() ** 2 * 120);
    const keys = [...MOVES[Math.floor(r() * MOVES.length)]];
    for (const m of MODS) if (r() < 0.2) keys.push(m);
    const turn = r() < 0.6;
    const seg: Seg = {
      n,
      keys,
      dx: turn ? (r() - 0.5) * 1200 : 0,
      dy: turn ? (r() - 0.5) * 500 : 0,
      jump: r() < 0.25 ? "tap" : r() < 0.15 ? "hold" : "",
      use: r() < 0.12,
      act: actions.length && r() < 0.1 ? actions[Math.floor(r() * actions.length)] : "",
    };
    segs.push(seg);
    total += n;
  }
  return segs;
}

export interface Violation {
  invariant: string;
  frame: number;
  place: string;
  detail: string;
}

const finite = (v: Vector3) => Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);

export function checker(spec: PlaceSpec) {
  const lim = { ...LIMITS, ...spec.limits };
  let finds = -1;
  let rising = 0;
  let falling = 0;
  let stuck = 0;
  let place = "";
  const up = new Vector3();
  const out = new Vector3();
  const down = new Vector3();
  return (s: Snapshot | null, frame: number): Violation | null => {
    if (!s) return null;
    const bad = (invariant: string, detail: string): Violation => ({ invariant, frame, place: s.place, detail });
    const count = pocket.count();
    if (count < finds) return bad("pocket", `pocket went from ${finds} finds to ${count}`);
    finds = count;
    if (storageLog.length) return bad("pocket", storageLog.join("; "));
    if (s.place !== place) {
      place = s.place;
      rising = falling = stuck = 0;
    }
    const { body, world } = s;
    if (!finite(body.position) || !finite(body.velocity) || !finite(s.feet)) return bad("finite", `position ${body.position.toArray()} velocity ${body.velocity.toArray()}`);
    for (const b of world.bodies) {
      if (!finite(b.position) || !finite(b.velocity)) return bad("finite", `body ${b.name ?? b.id} at ${b.position.toArray()}`);
      if (b.kind === "dynamic" && b.velocity.length() > lim.speed) return bad("speed", `body ${b.name ?? b.id} at ${b.velocity.length().toFixed(1)} m/s`);
      if (b.held && b.position.distanceTo(body.position) > lim.reach) return bad("reach", `held ${b.name ?? b.id} ${b.position.distanceTo(body.position).toFixed(2)} m away`);
    }
    if (!spec.inside(s.feet, s.place)) return bad("bounds", `feet ${s.feet.toArray().map((n) => n.toFixed(2))}`);
    world.gravityAt(body.position, up);
    const g = up.length();
    if (g > 1e-3 && body.gravityScale > 0) {
      up.divideScalar(-g);
      const ride = body.position.distanceTo(s.feet);
      const under = world.raycast(body.position, down.copy(up).negate(), ride + 0.35, (b) => b !== body && b !== s.legs);
      const vu = body.velocity.dot(up);
      rising = vu > 0.05 && !under ? rising + DT : 0;
      falling = vu < -0.05 && !under ? falling + DT : 0;
      if (rising > lim.rise) return bad("rise", `rising ${rising.toFixed(2)} s at ${vu.toFixed(2)} m/s, gravity ${g.toFixed(2)}, feet ${s.feet.toArray().map((n) => n.toFixed(1))}`);
      if (falling > lim.fall) return bad("fall", `falling ${falling.toFixed(2)} s at ${vu.toFixed(2)} m/s, feet ${s.feet.toArray().map((n) => n.toFixed(1))}`);
    } else if (body.gravityScale > 0) {
      rising += DT;
      if (rising > lim.rise && body.velocity.length() > 0.05) return bad("rise", `no gravity for ${rising.toFixed(2)} s, drifting ${body.velocity.length().toFixed(2)} m/s, feet ${s.feet.toArray().map((n) => n.toFixed(1))}`);
    } else rising = falling = 0;
    if (frame % 4 === 0) {
      const own = (b: Body) => b !== body && b !== s.legs && !b.held && b.kind !== "dynamic";
      const r = (body.shape as { radius?: number }).radius ?? 0.3;
      world.clearance(body.position, r * 0.7, own, out);
      const depth = out.distanceTo(body.position);
      stuck = depth > 0.12 ? stuck + 4 * DT : 0;
      if (stuck > lim.embedded) return bad("embedded", `inside solid geometry ${stuck.toFixed(2)} s, ${depth.toFixed(2)} m deep at ${body.position.toArray().map((n) => n.toFixed(2))}`);
    }
    return null;
  };
}

export interface Run {
  violation: Violation | null;
  frames: number;
}

export function play(spec: PlaceSpec, seed: number, segs: Seg[]): Run {
  const random = Math.random;
  Math.random = rng(seed ^ 0x9e3779b9);
  localStorage.clear();
  sessionStorage.clear();
  window.dispatchEvent(new StorageEvent("storage", { key: null }));
  forget();
  const probe = spec.open(seed);
  watchStorage(true);
  const check = checker(spec);
  let frame = 0;
  let held = new Set<string>();
  try {
    for (const seg of segs) {
      const want = new Set(seg.keys);
      if (seg.jump === "hold") want.add("Space");
      for (const k of held) if (!want.has(k)) probe.key(k, false);
      for (const k of want) if (!held.has(k)) probe.key(k, true);
      held = want;
      if (seg.act) probe.act(seg.act);
      for (let i = 0; i < seg.n; i++) {
        if (seg.jump === "tap" && i === 0) probe.key("Space", true);
        if (seg.jump === "tap" && i === 2) probe.key("Space", false);
        probe.look(seg.dx / seg.n, seg.dy / seg.n);
        const using = seg.use && i === 1;
        probe.tick(DT, using);
        if (using) probe.use();
        const v = check(probe.state(), frame);
        frame++;
        if (v) return { violation: v, frames: frame };
        if (probe.done?.()) return { violation: null, frames: frame };
      }
    }
    return { violation: null, frames: frame };
  } finally {
    probe.dispose();
    watchStorage(false);
    Math.random = random;
  }
}

export interface Failure {
  seed: number;
  violation: Violation;
  shortest: Seg[];
  frames: number;
}

const same = (a: Violation, b: Violation | null) => !!b && a.invariant === b.invariant && a.place === b.place;

export function shrink(spec: PlaceSpec, seed: number, segs: Seg[], first: Violation, budgetMs = 8000): Seg[] {
  const until = performance.now() + budgetMs;
  let best = segs;
  let frames = first.frame + 1;
  best = cut(best, frames);
  const fails = (s: Seg[]) => {
    const r = play(spec, seed, s);
    if (!same(first, r.violation)) return false;
    frames = r.violation!.frame + 1;
    return true;
  };
  for (let chunk = Math.ceil(best.length / 2); chunk >= 1 && performance.now() < until; chunk = Math.floor(chunk / 2)) {
    for (let i = 0; i + chunk <= best.length && performance.now() < until; ) {
      const next = [...best.slice(0, i), ...best.slice(i + chunk)];
      if (next.length && fails(next)) best = cut(next, frames);
      else i += chunk;
    }
  }
  for (let i = 0; i < best.length && performance.now() < until; i++) {
    for (const simpler of [{ dx: 0, dy: 0 }, { use: false }, { act: "" }, { jump: "" as const }, { n: Math.max(1, Math.floor(best[i].n / 2)) }]) {
      const next = best.map((s, j) => (j === i ? { ...s, ...simpler } : s));
      if (JSON.stringify(next[i]) !== JSON.stringify(best[i]) && fails(next)) best = cut(next, frames);
    }
  }
  return best;
}

function cut(segs: Seg[], frames: number) {
  const out: Seg[] = [];
  let left = frames;
  for (const s of segs) {
    if (left <= 0) break;
    out.push({ ...s, n: Math.min(s.n, left) });
    left -= s.n;
  }
  return out;
}

export interface Known {
  id: string;
  invariant: string;
  place?: string;
}

export function fuzz(spec: PlaceSpec, seeds: number[], known: Known[] = []) {
  const failures: Failure[] = [];
  const tolerated: { id: string; seed: number; violation: Violation }[] = [];
  for (const seed of seeds) {
    const segs = program(seed, FRAMES || (spec.frames ?? 1200), spec.actions);
    const r = play(spec, seed, segs);
    if (!r.violation) continue;
    const k = known.find((x) => x.invariant === r.violation!.invariant && (!x.place || x.place === r.violation!.place));
    if (k) {
      tolerated.push({ id: k.id, seed, violation: r.violation });
      continue;
    }
    const shortest = shrink(spec, seed, segs, r.violation);
    const f = { seed, violation: r.violation, shortest, frames: shortest.reduce((n, s) => n + s.n, 0) };
    failures.push(f);
    console.log("FUZZ FAILURE", describeFailure(spec, f));
  }
  return { failures, tolerated };
}

export const describeFailure = (spec: PlaceSpec, f: Failure) =>
  `${spec.id} ${f.violation.invariant} at frame ${f.violation.frame} in ${f.violation.place}: ${f.violation.detail}\n  replay: play(${spec.id}, ${f.seed}, ${JSON.stringify(f.shortest)})`;

export const seedList = (base: number, count: number) => Array.from({ length: count }, (_, i) => base + i * 7919);
