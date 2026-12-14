import { BALL, cellAt, type Track } from "./track";
import { cross, dist, dot, len, madd, norm, qaxis, qconj, qmul, qrot, qrows, qslerp, rot, scale, sub, type Q, type V } from "./vec";

export const STEP = 1 / 120;
export const G = 9.8;
export const TILT = 0.42;
export const ROLLING = 5 / 7;
const TILT_TAU = 0.2;
const ALIGN_TAU = 0.42;
const VMAX = 7;
const ROLL = 0.2;
const DAMP = 0.05;
const MOVE = 0.2 * BALL;
const AIR_FALL = 0.5;
const AIR_DROP = 1.1;
const X: V = [1, 0, 0];
const Y: V = [0, 1, 0];
const Z: V = [0, 0, 1];
const SAVE_EVERY = 10;

export interface Input {
  x: number;
  y: number;
  back?: boolean;
}

export type Ev =
  | { kind: "gate"; k: number }
  | { kind: "fall"; k: number }
  | { kind: "back"; k: number }
  | { kind: "hit"; speed: number; rod: boolean }
  | { kind: "finish"; time: number }
  | { kind: "tip"; saw: number };

export interface SawState {
  th: number;
  w: number;
  on: boolean;
}

export interface Sim {
  track: Track;
  p: V;
  v: V;
  align: Q;
  q: Q;
  tilt: [number, number];
  node: number;
  save: number;
  cp: number;
  t: number;
  air: number;
  done: boolean;
  falls: number;
  steps: number;
  touch: V | null;
  touchAge: number;
  rolled: number;
  saws: SawState[];
  events: Ev[];
  hitCool: number;
}

export function frameAt(track: Track, node: number): Q {
  const nodes = track.nodes;
  const nd = nodes[node];
  const u = nd.u;
  let h: V = [0, 0, 0];
  for (let j = node; j < Math.min(nodes.length, node + 7); j++) if (dot(nodes[j].u, u) > 0.7) h = madd(h, nodes[j].h, 1);
  h = norm(madd(h, u, -dot(h, u)));
  if (len(h) < 0.5) h = nd.h;
  const r = cross(h, u);
  return qrows(r, u, [-h[0], -h[1], -h[2]]);
}

export function upright(align: Q, u: V): Q {
  const a = qrot(align, u);
  const c = cross(a, Y);
  const sn = len(c);
  const cs = dot(a, Y);
  if (sn < 1e-6) return cs > 0 ? align : qmul(qaxis(X, Math.PI), align);
  return qmul(qaxis(scale(c, 1 / sn), Math.atan2(sn, cs)), align);
}

export function create(track: Track): Sim {
  const g0 = track.gates[0];
  const align = frameAt(track, g0.node);
  return {
    track,
    p: [...g0.p],
    v: [0, 0, 0],
    align,
    q: align,
    tilt: [0, 0],
    node: g0.node,
    save: g0.node,
    cp: 0,
    t: 0,
    air: 0,
    done: false,
    falls: 0,
    steps: 0,
    touch: null,
    touchAge: 0,
    rolled: 0,
    saws: track.saws.map((s) => ({ th: -s.max, w: 0, on: false })),
    events: [],
    hitCool: 0,
  };
}

export function gravity(sim: Sim): V {
  return qrot(qconj(sim.q), [0, -G, 0]);
}

export const tiltQuat = (tx: number, ty: number) => qmul(qaxis(X, -ty * TILT), qaxis(Z, -tx * TILT));

function respawn(sim: Sim, kind: "fall" | "back") {
  const gate = sim.track.gates[sim.cp];
  const node = kind === "fall" ? Math.max(sim.save, gate.node) : gate.node;
  const nd = sim.track.nodes[node];
  sim.p = node === gate.node ? [...gate.p] : madd(nd.p, nd.n, BALL);
  sim.v = [0, 0, 0];
  sim.node = node;
  sim.save = node;
  sim.align = upright(sim.align, nd.u);
  sim.tilt = [0, 0];
  sim.touch = null;
  sim.touchAge = 0;
  if (kind === "fall") sim.falls++;
  sim.events.push({ kind, k: sim.cp });
}

let cx = 0;
let cy = 0;
let cz = 0;

function closestTri(px: number, py: number, pz: number, t: Float64Array, o: number) {
  const ax = t[o], ay = t[o + 1], az = t[o + 2];
  const abx = t[o + 3] - ax, aby = t[o + 4] - ay, abz = t[o + 5] - az;
  const acx = t[o + 6] - ax, acy = t[o + 7] - ay, acz = t[o + 8] - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) return set(ax, ay, az);
  const bpx = px - t[o + 3], bpy = py - t[o + 4], bpz = pz - t[o + 5];
  const d3 = abx * bpx + aby * bpy + abz * bpz;
  const d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return set(t[o + 3], t[o + 4], t[o + 5]);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    return set(ax + abx * v, ay + aby * v, az + abz * v);
  }
  const cpx = px - t[o + 6], cpy = py - t[o + 7], cpz = pz - t[o + 8];
  const d5 = abx * cpx + aby * cpy + abz * cpz;
  const d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return set(t[o + 6], t[o + 7], t[o + 8]);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    return set(ax + acx * w, ay + acy * w, az + acz * w);
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    return set(t[o + 3] + (t[o + 6] - t[o + 3]) * w, t[o + 4] + (t[o + 7] - t[o + 4]) * w, t[o + 5] + (t[o + 8] - t[o + 5]) * w);
  }
  const den = 1 / (va + vb + vc);
  const v = vb * den;
  const w = vc * den;
  return set(ax + abx * v + acx * w, ay + aby * v + acy * w, az + abz * v + acz * w);
}

function set(x: number, y: number, z: number) {
  cx = x;
  cy = y;
  cz = z;
}

function closestSeg(px: number, py: number, pz: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const l2 = dx * dx + dy * dy + dz * dz;
  let f = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy + (pz - az) * dz) / l2 : 0;
  f = f < 0 ? 0 : f > 1 ? 1 : f;
  set(ax + dx * f, ay + dy * f, az + dz * f);
}

function contact(sim: Sim, reach: number, g: V, vs: V | null, rod: boolean) {
  const p = sim.p;
  let nx = p[0] - cx, ny = p[1] - cy, nz = p[2] - cz;
  const d2 = nx * nx + ny * ny + nz * nz;
  if (d2 >= reach * reach) return false;
  const d = Math.sqrt(d2);
  if (d < 1e-9) {
    const n = sim.track.nodes[sim.node].n;
    nx = n[0];
    ny = n[1];
    nz = n[2];
  } else {
    nx /= d;
    ny /= d;
    nz /= d;
  }
  const push = reach - d;
  p[0] += nx * push;
  p[1] += ny * push;
  p[2] += nz * push;
  const v = sim.v;
  const rx = v[0] - (vs ? vs[0] : 0), ry = v[1] - (vs ? vs[1] : 0), rz = v[2] - (vs ? vs[2] : 0);
  const vn = rx * nx + ry * ny + rz * nz;
  if (vn < 0) {
    const e = 0.3 * Math.min(1, Math.max(0, (-vn - 0.5) / 1.2));
    v[0] -= nx * vn * (1 + e);
    v[1] -= ny * vn * (1 + e);
    v[2] -= nz * vn * (1 + e);
    if (-vn > 0.7 && sim.hitCool <= 0) {
      sim.events.push({ kind: "hit", speed: -vn, rod });
      sim.hitCool = 0.06;
    }
  }
  const up = -(nx * g[0] + ny * g[1] + nz * g[2]);
  if (!sim.touch || sim.touchAge > 0 || up > -dot(sim.touch, g)) sim.touch = [nx, ny, nz];
  sim.touchAge = 0;
  return true;
}

function collide(sim: Sim, g: V) {
  const track = sim.track;
  const tris = track.tris;
  const caps = track.caps;
  for (let iter = 0; iter < 4; iter++) {
    let any = false;
    const p = sim.p;
    const cell = cellAt(track, p);
    if (cell) {
      const bounds = track.bounds;
      for (const i of cell.t) {
        const b = i * 4;
        const bx = p[0] - bounds[b], by = p[1] - bounds[b + 1], bz = p[2] - bounds[b + 2];
        const reach = bounds[b + 3] + BALL;
        if (bx * bx + by * by + bz * bz > reach * reach) continue;
        closestTri(p[0], p[1], p[2], tris, i * 9);
        if (contact(sim, BALL, g, null, false)) any = true;
      }
      for (const i of cell.c) {
        const o = i * 7;
        const mx = p[0] - (caps[o] + caps[o + 3]) / 2, my = p[1] - (caps[o + 1] + caps[o + 4]) / 2, mz = p[2] - (caps[o + 2] + caps[o + 5]) / 2;
        const hx = caps[o + 3] - caps[o], hy = caps[o + 4] - caps[o + 1], hz = caps[o + 5] - caps[o + 2];
        const reach = Math.sqrt(hx * hx + hy * hy + hz * hz) / 2 + caps[o + 6] + BALL;
        if (mx * mx + my * my + mz * mz > reach * reach) continue;
        closestSeg(p[0], p[1], p[2], caps[o], caps[o + 1], caps[o + 2], caps[o + 3], caps[o + 4], caps[o + 5]);
        if (contact(sim, BALL + caps[o + 6], g, null, true)) any = true;
      }
    }
    for (let k = 0; k < track.saws.length; k++) if (sawContact(sim, k, g)) any = true;
    if (!any) break;
  }
}

export function plank(track: Track, k: number, th: number) {
  const s = track.saws[k];
  return { f: rot(s.h, s.r, -th), n: rot(s.u, s.r, -th) };
}

function sawContact(sim: Sim, k: number, g: V) {
  const saw = sim.track.saws[k];
  const p = sim.p;
  const rel = sub(p, saw.pivot);
  if (dot(rel, rel) > (saw.len / 2 + 1) ** 2) return false;
  const st = sim.saws[k];
  const { f, n } = plank(sim.track, k, st.th);
  const x = dot(rel, f);
  const z = dot(rel, saw.r);
  const hl = saw.len / 2;
  const hw = saw.width / 2;
  const omega = madd([0, 0, 0], saw.r, -st.w);
  let any = false;
  const cxl = Math.max(-hl, Math.min(hl, x));
  const czl = Math.max(-hw, Math.min(hw, z));
  const c = madd(madd(saw.pivot, f, cxl), saw.r, czl);
  set(c[0], c[1], c[2]);
  if (contact(sim, BALL, g, cross(omega, sub(c, saw.pivot)), false)) any = true;
  for (const side of [-1, 1]) {
    const a = madd(madd(madd(saw.pivot, f, -hl), saw.r, side * hw), n, 0.3);
    const b = madd(madd(madd(saw.pivot, f, hl), saw.r, side * hw), n, 0.3);
    closestSeg(p[0], p[1], p[2], a[0], a[1], a[2], b[0], b[1], b[2]);
    const at: V = [cx, cy, cz];
    if (contact(sim, BALL + 0.05, g, cross(omega, sub(at, saw.pivot)), true)) any = true;
  }
  return any;
}

function sawStep(sim: Sim) {
  const track = sim.track;
  for (let k = 0; k < track.saws.length; k++) {
    const saw = track.saws[k];
    const st = sim.saws[k];
    const { f, n } = plank(track, k, st.th);
    const rel = sub(sim.p, saw.pivot);
    const x = dot(rel, f);
    const y = dot(rel, n);
    const on = Math.abs(x) <= saw.len / 2 + 0.1 && Math.abs(dot(rel, saw.r)) <= saw.width / 2 && y > 0 && y < 0.7;
    const target = on ? (x > 0.12 ? saw.max : x < -0.12 ? -saw.max : st.th) : -saw.max;
    const before = Math.sign(st.th);
    st.w = Math.max(-1.6, Math.min(1.6, (target - st.th) * 7));
    st.th = Math.max(-saw.max, Math.min(saw.max, st.th + st.w * STEP));
    if (Math.sign(st.th) !== before && before !== 0 && on) sim.events.push({ kind: "tip", saw: k });
    st.on = on;
  }
}

function progress(sim: Sim) {
  const nodes = sim.track.nodes;
  const p = sim.p;
  let best = sim.node;
  let bd = Infinity;
  const lo = Math.max(0, sim.node - 12);
  const hi = Math.min(nodes.length - 1, sim.node + 40);
  for (let i = lo; i <= hi; i++) {
    const nd = nodes[i];
    const d = dist(p, madd(nd.p, nd.n, BALL));
    if (d < bd) {
      bd = d;
      best = i;
    }
  }
  if (bd > 1.3 && sim.touchAge === 0) {
    for (let i = 0; i < nodes.length; i++) {
      const nd = nodes[i];
      const d = dist(p, madd(nd.p, nd.n, BALL));
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
  }
  if (bd < 1.3) sim.node = best;
  return bd;
}

export function step(sim: Sim, input: Input) {
  const track = sim.track;
  sim.steps++;
  sim.hitCool -= STEP;
  let ix = Number.isFinite(input.x) ? input.x : 0;
  let iy = Number.isFinite(input.y) ? input.y : 0;
  const m = Math.hypot(ix, iy);
  if (m > 1) {
    ix /= m;
    iy /= m;
  }
  const k = 1 - Math.exp(-STEP / TILT_TAU);
  sim.tilt[0] += (ix - sim.tilt[0]) * k;
  sim.tilt[1] += (iy - sim.tilt[1]) * k;
  sim.align = qslerp(sim.align, upright(sim.align, track.nodes[sim.node].u), 1 - Math.exp(-STEP / ALIGN_TAU));
  sim.q = qmul(tiltQuat(sim.tilt[0], sim.tilt[1]), sim.align);
  if (input.back && !sim.done) {
    respawn(sim, "back");
    return;
  }
  const g = gravity(sim);
  const speed = len(sim.v);
  const n = Math.min(16, Math.max(1, Math.ceil((speed * STEP) / MOVE)));
  const h = STEP / n;
  const before: V = [...sim.p];
  for (let s = 0; s < n; s++) {
    const v = sim.v;
    let ax = g[0], ay = g[1], az = g[2];
    const t = sim.touch;
    if (t && sim.touchAge < 0.03) {
      const gn = g[0] * t[0] + g[1] * t[1] + g[2] * t[2];
      ax = (g[0] - t[0] * gn) * ROLLING + t[0] * gn;
      ay = (g[1] - t[1] * gn) * ROLLING + t[1] * gn;
      az = (g[2] - t[2] * gn) * ROLLING + t[2] * gn;
      const vn = v[0] * t[0] + v[1] * t[1] + v[2] * t[2];
      const tx = v[0] - t[0] * vn, ty = v[1] - t[1] * vn, tz = v[2] - t[2] * vn;
      const sp = Math.hypot(tx, ty, tz);
      if (sp > 1e-6) {
        const r = Math.min(ROLL, sp / h) / sp;
        ax -= tx * r;
        ay -= ty * r;
        az -= tz * r;
      }
    }
    v[0] += ax * h;
    v[1] += ay * h;
    v[2] += az * h;
    const damp = 1 - DAMP * h;
    v[0] *= damp;
    v[1] *= damp;
    v[2] *= damp;
    let sp = Math.hypot(v[0], v[1], v[2]);
    if (sp > track.vcap && sim.touchAge < 0.03) {
      const f = 1 / (1 + 10 * h * (sp - track.vcap));
      v[0] *= f;
      v[1] *= f;
      v[2] *= f;
      sp *= f;
    }
    if (sp > VMAX) {
      v[0] *= VMAX / sp;
      v[1] *= VMAX / sp;
      v[2] *= VMAX / sp;
    }
    sim.p[0] += v[0] * h;
    sim.p[1] += v[1] * h;
    sim.p[2] += v[2] * h;
    sim.touchAge += h;
    collide(sim, g);
  }
  sim.rolled += dist(before, sim.p);
  sawStep(sim);
  const off = progress(sim);
  if (!sim.done) {
    sim.t += STEP;
    for (let j = sim.cp + 1; j < track.gates.length; j++)
      if (dist(sim.p, track.gates[j].p) < 0.85) {
        for (let k2 = sim.cp + 1; k2 <= j; k2++) sim.events.push({ kind: "gate", k: k2 });
        sim.cp = j;
        break;
      }
    const f = track.finish;
    if (sim.cp === track.gates.length - 1 && dist(sim.p, madd(f.bottom, f.u, BALL)) < 0.65) {
      sim.done = true;
      sim.events.push({ kind: "finish", time: sim.t });
    }
  }
  const here = track.nodes[sim.node];
  const next = track.gates[sim.cp + 1];
  if (!sim.done && sim.touchAge < 0.03 && sim.node >= sim.save + SAVE_EVERY && (!next || sim.node < next.node) && safeSpot(track, sim.node)) sim.save = sim.node;
  let dropping = false;
  for (let j = Math.max(0, sim.node - 16); j <= sim.node && !dropping; j++) dropping = track.nodes[j].prof.kind === "air";
  if (len(sim.p) > track.radius - BALL - 0.01 || sim.touchAge > (dropping ? AIR_DROP : AIR_FALL) || (off > 1.3 && sim.touchAge > 0.25)) {
    if (sim.done) {
      const f = track.finish;
      sim.p = madd(f.bottom, f.u, BALL);
      sim.v = [0, 0, 0];
    } else respawn(sim, "fall");
  }
  sim.air = sim.touchAge;
}

function safeSpot(track: Track, i: number) {
  for (let j = Math.max(0, i - 8); j <= Math.min(track.nodes.length - 1, i + 8); j++) {
    const nd = track.nodes[j];
    const k = nd.prof.kind;
    if (nd.saw !== undefined || k === "air" || k === "saw" || k === "bowl" || k === "beam" || (k === "rods" && !nd.prof.guard)) return false;
  }
  return true;
}

export function take(sim: Sim) {
  const out = sim.events;
  sim.events = [];
  return out;
}

export interface Runner {
  acc: number;
}

export const MAX_FRAME = 0.25;

export function advance(sim: Sim, runner: Runner, dt: number, input: Input | ((sim: Sim) => Input), each?: (sim: Sim) => void) {
  runner.acc += Math.min(MAX_FRAME, Math.max(0, dt));
  let stepped = 0;
  while (runner.acc >= STEP) {
    runner.acc -= STEP;
    const now = typeof input === "function" ? input(sim) : input;
    step(sim, stepped === 0 ? now : { x: now.x, y: now.y });
    stepped++;
    each?.(sim);
  }
  return stepped;
}

export const ballWorld = (sim: Sim) => qrot(sim.q, sim.p);
