import { BALL, type Node, type Track } from "./track";
import { G, ROLLING, TILT, type Input, type Sim } from "./sim";
import { dot, madd, qconj, qrot, sub, type V } from "./vec";

export type Skill = "random" | "competent" | "perfect";
export type Rand = () => number;

const SKILL = {
  competent: { pace: 0.85, every: 0.1, noise: 0.14, look: 0.55 },
  perfect: { pace: 1.3, every: 0, noise: 0.02, look: 0.5 },
};

function safe(node: Node, next: Node | undefined) {
  const p = node.prof;
  let v: number;
  let lateral: number;
  switch (p.kind) {
    case "gutter":
      v = 2.6 * Math.min(1.2, p.width / 1.4);
      lateral = 2.4;
      break;
    case "flat":
      v = 1.5;
      lateral = 0.9;
      break;
    case "beam":
      v = 1.2 * (p.width / 0.8);
      lateral = 0.6;
      break;
    case "rods":
      v = p.guard ? 2.0 : 1.1;
      lateral = p.guard ? 1.6 : 0.6;
      break;
    case "cage":
      v = 3.2;
      lateral = 6;
      break;
    case "saw":
      v = 0.8;
      lateral = 1;
      break;
    case "air":
      v = 1.0;
      lateral = 1;
      break;
    default:
      v = 1.2;
      lateral = 1;
  }
  if (next) {
    const ds = Math.max(0.05, next.s - node.s);
    const k = Math.acos(Math.max(-1, Math.min(1, dot(node.h, next.h)))) / ds;
    if (k > 1e-3) v = Math.min(v, Math.sqrt(lateral / k));
  }
  return v;
}

export function speeds(track: Track) {
  const nodes = track.nodes;
  const raw = nodes.map((n, i) => safe(n, nodes[i + 1]));
  const out = [...raw];
  const brake = 1.1;
  for (let i = out.length - 2; i >= 0; i--) {
    const ds = Math.max(0, nodes[i + 1].s - nodes[i].s);
    out[i] = Math.min(out[i], Math.sqrt(out[i + 1] ** 2 + 2 * brake * ds));
  }
  return out;
}

export interface Bot {
  input(sim: Sim): Input;
}

export function createBot(skill: Skill, rnd: Rand, track: Track): Bot {
  if (skill === "random") {
    let x = 0;
    let y = 0;
    return {
      input() {
        const k = 1 / 120 / 0.6;
        x += -x * k + (rnd() * 2 - 1) * 0.22;
        y += -y * k + (rnd() * 2 - 1) * 0.22;
        x = Math.max(-1, Math.min(1, x));
        y = Math.max(-1, Math.min(1, y));
        return { x, y };
      },
    };
  }
  const cfg = SKILL[skill];
  const table = speeds(track);
  let held: Input = { x: 0, y: 0 };
  let wait = 0;
  const nx = () => (rnd() * 2 - 1) * cfg.noise;
  return {
    input(sim) {
      wait -= 1 / 120;
      if (wait > 0) return held;
      wait = cfg.every;
      held = steer(sim, table, cfg.pace, cfg.look);
      held = { x: Math.max(-1, Math.min(1, held.x + nx())), y: Math.max(-1, Math.min(1, held.y + nx())) };
      return held;
    },
  };
}

function ahead(track: Track, i: number, metres: number) {
  const nodes = track.nodes;
  const s = nodes[i].s + metres;
  let j = i;
  while (j + 1 < nodes.length && nodes[j + 1].s < s) j++;
  if (j === i && i + 1 < nodes.length) j = i + 1;
  return j;
}

export function steer(sim: Sim, table: number[], pace: number, look: number): Input {
  const track = sim.track;
  const nodes = track.nodes;
  const i = sim.node;
  const nd = nodes[i];
  const j = ahead(track, i, look);
  const tgt = nodes[j];
  const dir = nd.prof.kind === "air" ? nd.h : sub(madd(tgt.p, tgt.n, BALL), sim.p);
  const t = norm2(dir, nd.n);
  const r = nd.r;
  const rel = sub(sim.p, madd(nd.p, nd.n, BALL));
  const e = dot(rel, r);
  const vr = dot(sim.v, r);
  const vf = dot(sim.v, t);
  let vt = table[i] * pace;
  if (sim.done) vt = 0;
  if (nd.saw !== undefined) {
    const st = sim.saws[nd.saw];
    const saw = track.saws[nd.saw];
    const x = dot(sub(sim.p, saw.pivot), saw.h);
    if (x > 0.15 && st.th < saw.max * 0.8) vt = 0;
  }
  const kv = 2.4;
  const kp = nd.prof.kind === "beam" || (nd.prof.kind === "rods" && !nd.prof.guard) ? 7 : 4;
  const kd = 3.2;
  const want: V = madd(madd([0, 0, 0], t, kv * (vt - vf)), r, -kp * e - kd * vr);
  const g0 = qrot(qconj(sim.align), [0, -G, 0]);
  const n = nd.n;
  const gt = madd(g0, n, -dot(g0, n));
  const need = madd(want, gt, -ROLLING);
  const w = qrot(sim.align, need);
  const reach = ROLLING * G;
  const ty = Math.asin(Math.max(-1, Math.min(1, -w[2] / reach))) / TILT;
  const tx = Math.asin(Math.max(-1, Math.min(1, w[0] / reach))) / TILT;
  return { x: Math.max(-1, Math.min(1, tx)), y: Math.max(-1, Math.min(1, ty)) };
}

function norm2(d: V, n: V): V {
  const f = madd(d, n, -dot(d, n));
  const l = Math.hypot(f[0], f[1], f[2]);
  return l > 1e-9 ? [f[0] / l, f[1] / l, f[2] / l] : [0, 0, 0];
}
