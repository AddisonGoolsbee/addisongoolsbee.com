export const W = 800;
export const H = 600;
export const ARENA = { area: W * H, min: 0.4, max: 1100 };

export function arena(cw: number, ch: number) {
  const a = Math.min(ARENA.max ** 2 / ARENA.area, Math.max(ARENA.min, cw / ch));
  const w = Math.round(Math.sqrt(ARENA.area * a));
  return { w, h: Math.round(ARENA.area / w) };
}
export const STEP = 1 / 60;
export const HULL_MAX = 5;
export const HULL_START = 4;
export const BOMBS_MAX = 3;
export const POWER_MAX = 5;
export const MAGNET = 140;
export const PICKUP_LIFE = 9;
export const INVULN = 1.5;
export const COMBO_TIME = 2.6;
export const SHARD_LIFE = 3.4;
export const SHARD_PULL = 48;
export const SHARDS_PER_MULT = 6;
export const MULT_MAX = 8;
export const BEACON_R = 62;
export const BEACON_FILL = 2.6;
export const BEACON_LIFE = 14;
export const BEACON_BLAST = 175;
export const TELEGRAPH = 0.8;
export const PHASE = 30;

export type Kind = "drifter" | "darter" | "orbiter" | "hunter" | "splitter" | "warden";
export type Drop = "hull" | "power" | "bomb" | "shard";

export interface Input {
  mx: number;
  my: number;
  ax: number;
  ay: number;
  fire: boolean;
  bomb: boolean;
}

export const IDLE: Input = { mx: 0, my: 0, ax: 1, ay: 0, fire: false, bomb: false };

export interface Foe {
  id: number;
  kind: Kind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hp: number;
  max: number;
  age: number;
  wake: number;
  cool: number;
  dash: number;
  aim: number;
  flash: number;
  heading: number;
}

export interface Shot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  r: number;
}

export interface Pickup {
  id: number;
  kind: Drop;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  pulled: boolean;
}

export interface Rock {
  x: number;
  y: number;
  r: number;
}

export interface Beacon {
  x: number;
  y: number;
  charge: number;
  life: number;
}

export type Formation = "ring" | "sweep" | "school";
export const FORMATIONS: Formation[] = ["ring", "sweep", "school"];
export const FORMATION_TITLE: Record<Formation, string> = { ring: "Ringed in: break out", sweep: "A wall of darters", school: "A school: bomb it" };

export interface Mine {
  x: number;
  y: number;
  fuse: number;
  r: number;
}

export type Event =
  | { kind: "shot"; x: number; y: number }
  | { kind: "spawn"; x: number; y: number; foe: Kind }
  | { kind: "hurt"; x: number; y: number; foe: Kind }
  | { kind: "kill"; x: number; y: number; foe: Kind; points: number; mult: number }
  | { kind: "hit"; x: number; y: number; hull: number }
  | { kind: "pickup"; x: number; y: number; drop: Drop }
  | { kind: "drop"; x: number; y: number; drop: Drop }
  | { kind: "fade"; x: number; y: number }
  | { kind: "bomb"; x: number; y: number }
  | { kind: "volley"; x: number; y: number }
  | { kind: "mine"; x: number; y: number }
  | { kind: "boom"; x: number; y: number; r: number }
  | { kind: "phase"; phase: number; title: string }
  | { kind: "combo"; mult: number }
  | { kind: "shard"; x: number; y: number; mult: number }
  | { kind: "beacon"; x: number; y: number }
  | { kind: "lit"; x: number; y: number; points: number; drop: Drop }
  | { kind: "dim"; x: number; y: number }
  | { kind: "formation"; form: Formation; title: string }
  | { kind: "chip"; x: number; y: number }
  | { kind: "over"; score: number };

export interface Player {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hull: number;
  power: number;
  bombs: number;
  invuln: number;
  cool: number;
  facing: number;
}

export interface Sim {
  rnd: () => number;
  w: number;
  h: number;
  t: number;
  ticks: number;
  phase: number;
  score: number;
  kills: number;
  combo: number;
  mult: number;
  comboT: number;
  hits: number;
  over: boolean;
  player: Player;
  foes: Foe[];
  shots: Shot[];
  bolts: Shot[];
  pickups: Pickup[];
  mines: Mine[];
  rocks: Rock[];
  beacon: Beacon | null;
  beaconT: number;
  lit: number;
  formT: number;
  formN: number;
  events: Event[];
  nextId: number;
  spawnT: number;
  anchorX: number;
  anchorY: number;
  anchorT: number;
  wardens: number;
  bombWas: boolean;
}

export const POINTS: Record<Kind, number> = { drifter: 50, darter: 100, orbiter: 150, hunter: 120, splitter: 200, warden: 2500 };
const RADIUS: Record<Kind, number> = { drifter: 12, darter: 11, orbiter: 14, hunter: 11, splitter: 19, warden: 36 };
const HP: Record<Kind, number> = { drifter: 1, darter: 1, orbiter: 3, hunter: 2, splitter: 5, warden: 70 };
const RAMS = new Set<Kind>(["drifter", "darter", "hunter"]);

export const PHASES = [
  "Drifters",
  "Darters charge",
  "Orbiters shoot back",
  "Red hunters",
  "Splitters",
  "The Warden",
  "Hunters speed up",
  "Crossfire",
  "Red pack",
  "The Warden returns",
];

export const wardenPhase = (n: number) => n >= 5 && (n - 5) % 4 === 0;
export const phaseTitle = (n: number) => (n < PHASES.length ? PHASES[n] : wardenPhase(n) ? "The Warden, again" : `Tide ${n - 8}: faster`);

export function mulberry32(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const len = (x: number, y: number) => Math.sqrt(x * x + y * y);

function keep<T>(xs: T[], alive: (x: T) => boolean) {
  let n = 0;
  for (const x of xs) if (alive(x)) xs[n++] = x;
  if (n !== xs.length) xs.length = n;
}

function rocks(rnd: () => number, w: number, h: number): Rock[] {
  const out: Rock[] = [];
  for (let tries = 0; out.length < 4 && tries < 200; tries++) {
    const r = 30 + rnd() * 16;
    const x = 90 + rnd() * (w - 180);
    const y = 90 + rnd() * (h - 180);
    if (len(x - w / 2, y - h / 2) < 150 + r) continue;
    if (out.some((o) => len(o.x - x, o.y - y) < o.r + r + 120)) continue;
    out.push({ x, y, r });
  }
  return out;
}

export function create(seed: number, size = { w: W, h: H }): Sim {
  const rnd = mulberry32(seed);
  const { w, h } = size;
  return {
    rnd,
    w,
    h,
    t: 0,
    ticks: 0,
    phase: 0,
    score: 0,
    kills: 0,
    combo: 0,
    mult: 1,
    comboT: 0,
    hits: 0,
    over: false,
    player: { x: w / 2, y: h / 2, vx: 0, vy: 0, r: 11, hull: HULL_START, power: 1, bombs: 1, invuln: 0, cool: 0, facing: -Math.PI / 2 },
    foes: [],
    shots: [],
    bolts: [],
    pickups: [],
    mines: [],
    rocks: rocks(rnd, w, h),
    beacon: null,
    beaconT: 6,
    lit: 0,
    formT: 18,
    formN: 0,
    events: [{ kind: "phase", phase: 0, title: PHASES[0] }],
    nextId: 1,
    spawnT: 1.2,
    anchorX: w / 2,
    anchorY: h / 2,
    anchorT: 0,
    wardens: 0,
    bombWas: false,
  };
}

export const redShare = (t: number) => 0.38 * clamp((t - 90) / 210, 0, 1);
export const redSpeed = (t: number) => 0.7 + 0.55 * clamp((t - 90) / 270, 0, 1) + (t >= 180 ? 0.1 : 0);
export const tide = (t: number) => 1 + Math.max(0, t - 180) / 180;
export const spawnGap = (t: number) => Math.max(0.3, 1.25 / (1 + t / 60)) / tide(t);
export const crowd = (t: number) => Math.min(48, Math.round(9 + t / 7));

function weights(s: Sim): [Kind, number][] {
  const t = s.t;
  const out: [Kind, number][] = [["drifter", 1]];
  if (t >= 30) out.push(["darter", 0.55]);
  if (t >= 60) out.push(["orbiter", 0.35]);
  if (t >= 120) out.push(["splitter", 0.22]);
  const sum = out.reduce((a, [, w]) => a + w, 0);
  const red = redShare(t);
  if (red > 0) out.push(["hunter", (sum * red) / (1 - red)]);
  return out;
}

function pick(s: Sim): Kind {
  const ws = weights(s);
  let r = s.rnd() * ws.reduce((a, [, w]) => a + w, 0);
  for (const [k, w] of ws) if ((r -= w) <= 0) return k;
  return ws[ws.length - 1][0];
}

export const inRock = (s: Sim, x: number, y: number, r: number) => s.rocks.some((k) => len(k.x - x, k.y - y) < k.r + r);

function pushOut(s: Sim, o: { x: number; y: number; r: number }) {
  for (const k of s.rocks) {
    const dx = o.x - k.x;
    const dy = o.y - k.y;
    const d = len(dx, dy) || 1;
    const min = k.r + o.r;
    if (d < min) {
      o.x = k.x + (dx / d) * min;
      o.y = k.y + (dy / d) * min;
    }
  }
}

function place(s: Sim, r: number) {
  const p = s.player;
  for (let i = 0; i < 20; i++) {
    const x = r + 10 + s.rnd() * (s.w - 2 * r - 20);
    const y = r + 10 + s.rnd() * (s.h - 2 * r - 20);
    if (len(x - p.x, y - p.y) > 230 && !inRock(s, x, y, r + 8)) return [x, y];
  }
  return [p.x < s.w / 2 ? s.w - r - 20 : r + 20, p.y < s.h / 2 ? s.h - r - 20 : r + 20];
}

export function spawn(s: Sim, kind: Kind, at?: [number, number], wake = TELEGRAPH) {
  const r = RADIUS[kind];
  const [x, y] = at ?? place(s, r);
  const hp = kind === "warden" ? HP.warden + 30 * s.wardens : HP[kind];
  const foe: Foe = { id: s.nextId++, kind, x, y, vx: 0, vy: 0, r, hp, max: hp, age: 0, wake, cool: 1 + s.rnd() * 1.5, dash: 0, aim: 0, flash: 0, heading: Math.atan2(s.player.y - y, s.player.x - x) };
  s.foes.push(foe);
  s.events.push({ kind: "spawn", x, y, foe: kind });
  return foe;
}

function drop(s: Sim, x: number, y: number, kind: Drop) {
  s.pickups.push({ id: s.nextId++, kind, x, y, vx: 0, vy: 0, life: kind === "shard" ? SHARD_LIFE : PICKUP_LIFE, pulled: false });
  if (kind !== "shard") s.events.push({ kind: "drop", x, y, drop: kind });
}

const need = (s: Sim): Drop => (s.player.hull <= 2 ? "hull" : s.player.power < POWER_MAX ? "power" : s.player.bombs < BOMBS_MAX ? "bomb" : "hull");

function rollDrop(s: Sim, f: Foe) {
  const p = s.player;
  if (f.kind === "warden") {
    drop(s, f.x - 24, f.y, "hull");
    drop(s, f.x + 24, f.y, "power");
    drop(s, f.x, f.y + 24, "bomb");
    return;
  }
  const big = f.kind === "orbiter" || f.kind === "splitter" ? 2 : 1;
  drop(s, f.x, f.y, "shard");
  const r = s.rnd();
  const hull = (0.006 + 0.009 * (HULL_MAX - p.hull)) * big;
  const power = (p.power < POWER_MAX ? 0.05 : 0) * big;
  const bomb = (p.bombs < BOMBS_MAX ? 0.018 : 0) * big;
  if (r < hull) drop(s, f.x, f.y, "hull");
  else if (r < hull + power) drop(s, f.x, f.y, "power");
  else if (r < hull + power + bomb) drop(s, f.x, f.y, "bomb");
}

function kill(s: Sim, f: Foe, scored = true) {
  f.hp = 0;
  if (scored) {
    s.kills++;
    const points = POINTS[f.kind] * s.mult;
    const mult = s.mult;
    s.score += points;
    s.events.push({ kind: "kill", x: f.x, y: f.y, foe: f.kind, points, mult });
    rollDrop(s, f);
  } else s.events.push({ kind: "kill", x: f.x, y: f.y, foe: f.kind, points: 0, mult: s.mult });
  if (f.kind === "splitter") {
    for (const d of [-1, 1]) {
      const c = spawn(s, "drifter", [clamp(f.x + d * 16, 14, s.w - 14), clamp(f.y, 14, s.h - 14)], 0.25);
      c.vx = d * 120;
    }
  }
  if (f.kind === "warden") s.spawnT = 2;
}

function shard(s: Sim, x: number, y: number) {
  s.combo++;
  s.comboT = COMBO_TIME;
  const mult = Math.min(MULT_MAX, 1 + Math.floor(s.combo / SHARDS_PER_MULT));
  if (mult > s.mult) s.events.push({ kind: "combo", mult });
  s.mult = mult;
  s.score += 10 * mult;
  s.events.push({ kind: "shard", x, y, mult });
}

function beacons(s: Sim, dt: number) {
  const p = s.player;
  if (!s.beacon) {
    s.beaconT -= dt;
    if (s.beaconT > 0) return;
    for (let i = 0; i < 30; i++) {
      const x = 90 + s.rnd() * (s.w - 180);
      const y = 90 + s.rnd() * (s.h - 180);
      const d = len(x - p.x, y - p.y);
      if (d < 170 || d > 460 || inRock(s, x, y, BEACON_R + 10)) continue;
      s.beacon = { x, y, charge: 0, life: BEACON_LIFE };
      s.events.push({ kind: "beacon", x, y });
      return;
    }
    s.beaconT = 1;
    return;
  }
  const b = s.beacon;
  b.life -= dt;
  if (len(p.x - b.x, p.y - b.y) < BEACON_R) b.charge += dt / BEACON_FILL;
  else b.charge = Math.max(0, b.charge - dt * 0.12);
  if (b.charge >= 1) {
    s.lit++;
    const points = 400 * s.mult;
    s.score += points;
    const gift = need(s);
    s.events.push({ kind: "lit", x: b.x, y: b.y, points, drop: gift });
    for (const f of s.foes) {
      if (f.hp <= 0 || f.wake > 0 || len(f.x - b.x, f.y - b.y) > BEACON_BLAST + f.r) continue;
      if (f.kind === "warden") damage(s, f, 10);
      else kill(s, f);
    }
    s.bolts = s.bolts.filter((o) => len(o.x - b.x, o.y - b.y) > BEACON_BLAST);
    drop(s, b.x, b.y - 26, gift);
    s.beacon = null;
    s.beaconT = 4;
  } else if (b.life <= 0) {
    s.events.push({ kind: "dim", x: b.x, y: b.y });
    s.beacon = null;
    s.beaconT = 2.5;
  }
}

function formation(s: Sim, form: Formation) {
  const p = s.player;
  const at = (x: number, y: number, r: number): [number, number] => {
    const o = { x: clamp(x, r + 6, s.w - r - 6), y: clamp(y, r + 6, s.h - r - 6), r };
    pushOut(s, o);
    return [o.x, o.y];
  };
  if (form === "ring") {
    const n = 14;
    const gap = Math.floor(s.rnd() * n);
    const turn = s.rnd() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      if ((i - gap + n) % n < 3) continue;
      const a = turn + (i / n) * Math.PI * 2;
      spawn(s, "drifter", at(p.x + Math.cos(a) * 240, p.y + Math.sin(a) * 240, 12), TELEGRAPH + 0.5);
    }
  } else if (form === "sweep") {
    const side = Math.floor(s.rnd() * 4);
    const n = side < 2 ? 6 : 8;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      const [x, y, heading] = side === 0 ? [40, u * s.h, 0] : side === 1 ? [s.w - 40, u * s.h, Math.PI] : side === 2 ? [u * s.w, 40, Math.PI / 2] : [u * s.w, s.h - 40, -Math.PI / 2];
      const f = spawn(s, "darter", at(x, y, 11), TELEGRAPH);
      f.heading = heading;
      f.aim = 0.9;
      f.cool = 0;
      f.dash = -1;
    }
  } else {
    const cx = p.x < s.w / 2 ? s.w - 110 : 110;
    const cy = p.y < s.h / 2 ? s.h - 100 : 100;
    for (let i = 0; i < 11; i++) {
      const a = s.rnd() * Math.PI * 2;
      const r = Math.sqrt(s.rnd()) * 55;
      spawn(s, "drifter", at(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 12), TELEGRAPH + 0.3);
    }
  }
  s.events.push({ kind: "formation", form, title: FORMATION_TITLE[form] });
}

function damage(s: Sim, f: Foe, n: number) {
  f.hp -= n;
  f.flash = 0.12;
  if (f.hp <= 0) kill(s, f);
  else s.events.push({ kind: "hurt", x: f.x, y: f.y, foe: f.kind });
}

function hurt(s: Sim, fromX: number, fromY: number) {
  const p = s.player;
  if (p.invuln > 0 || s.over) return;
  p.hull--;
  s.hits++;
  p.invuln = INVULN;
  p.power = Math.max(1, p.power - 1);
  s.combo = 0;
  s.mult = 1;
  s.comboT = 0;
  const d = len(p.x - fromX, p.y - fromY) || 1;
  p.vx = ((p.x - fromX) / d) * 420;
  p.vy = ((p.y - fromY) / d) * 420;
  s.bolts = s.bolts.filter((b) => len(b.x - p.x, b.y - p.y) > 110);
  s.events.push({ kind: "hit", x: p.x, y: p.y, hull: p.hull });
  if (p.hull <= 0) {
    s.over = true;
    s.events.push({ kind: "over", score: s.score });
  }
}

function bolt(s: Sim, x: number, y: number, a: number, speed: number) {
  s.bolts.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: 5, r: 5 });
}

function fire(s: Sim, ax: number, ay: number) {
  const p = s.player;
  const a = Math.atan2(ay, ax);
  p.facing = a;
  const lv = p.power;
  const rate = [0, 6.5, 9, 9, 9, 10][lv];
  p.cool = 1 / rate;
  const fan = lv >= 5 ? [-0.24, -0.12, 0, 0.12, 0.24] : lv === 4 ? [-0.16, 0, 0.16] : [0];
  const side = lv === 3 ? [-6, 6] : [0];
  const speed = 650;
  for (const da of fan)
    for (const off of side) {
      const aa = a + da;
      const ox = -Math.sin(a) * off;
      const oy = Math.cos(a) * off;
      s.shots.push({ x: p.x + ox + Math.cos(aa) * 14, y: p.y + oy + Math.sin(aa) * 14, vx: Math.cos(aa) * speed, vy: Math.sin(aa) * speed, life: 0.85, r: 4 });
    }
  s.events.push({ kind: "shot", x: p.x, y: p.y });
}

function bombNow(s: Sim) {
  const p = s.player;
  p.bombs--;
  s.bolts = [];
  s.events.push({ kind: "bomb", x: p.x, y: p.y });
  for (const f of s.foes) if (f.hp > 0 && f.wake <= 0 && len(f.x - p.x, f.y - p.y) < 260 + f.r) damage(s, f, f.kind === "warden" ? 12 : 8);
  for (const m of s.mines) m.fuse = Math.max(m.fuse, 0.6);
  p.invuln = Math.max(p.invuln, 0.5);
}

function move(s: Sim, f: Foe, dt: number) {
  const p = s.player;
  const dx = p.x - f.x;
  const dy = p.y - f.y;
  const d = len(dx, dy) || 1;
  const tf = tide(s.t);
  if (f.kind === "drifter") {
    const top = 92 * tf;
    f.vx += (dx / d) * 170 * dt;
    f.vy += (dy / d) * 170 * dt;
    const v = len(f.vx, f.vy);
    if (v > top) {
      f.vx *= top / v;
      f.vy *= top / v;
    }
  } else if (f.kind === "hunter") {
    const want = Math.atan2(dy, dx);
    let da = want - f.heading;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    f.heading += clamp(da, -2.4 * dt, 2.4 * dt);
    const v = 150 * redSpeed(s.t) * tf;
    f.vx = Math.cos(f.heading) * v;
    f.vy = Math.sin(f.heading) * v;
  } else if (f.kind === "darter") {
    if (f.dash > 0 && f.aim <= 0) {
      f.dash -= dt;
      if (f.dash <= 0) f.cool = 1.6 + s.rnd() * 1.2;
    } else if (f.aim > 0) {
      f.aim -= dt;
      f.vx *= 0.9;
      f.vy *= 0.9;
      if (f.aim <= 0) {
        f.dash = f.dash < 0 ? 1.6 : 0.55;
        f.vx = Math.cos(f.heading) * 430 * tf;
        f.vy = Math.sin(f.heading) * 430 * tf;
      }
    } else {
      f.cool -= dt;
      f.vx = (dx / d) * 40;
      f.vy = (dy / d) * 40;
      if (f.cool <= 0) {
        f.aim = 0.65;
        f.heading = Math.atan2(dy, dx);
      }
    }
  } else if (f.kind === "orbiter") {
    const ring = 210;
    const tx = -dy / d;
    const ty = dx / d;
    const pull = (d - ring) / ring;
    f.vx = (dx / d) * pull * 120 + tx * 70;
    f.vy = (dy / d) * pull * 120 + ty * 70;
    f.cool -= dt;
    if (f.cool <= 0) {
      f.cool = 2.3 / tf;
      const a = Math.atan2(dy, dx);
      const spread = s.t >= 210 ? [-0.3, 0, 0.3] : [0];
      for (const da of spread) bolt(s, f.x, f.y, a + da, 175 * Math.min(1.4, tf));
      s.events.push({ kind: "volley", x: f.x, y: f.y });
    }
  } else if (f.kind === "splitter") {
    f.vx = (dx / d) * 45 * tf;
    f.vy = (dy / d) * 45 * tf;
  } else {
    const cx = s.w / 2 + Math.cos(f.age * 0.4) * 180;
    const cy = s.h / 2 + Math.sin(f.age * 0.55) * 120;
    f.vx = (cx - f.x) * 0.8;
    f.vy = (cy - f.y) * 0.8;
    f.cool -= dt;
    if (f.cool <= 0) {
      const rage = f.hp < f.max / 2;
      f.cool = rage ? 1.9 : 2.6;
      const n = rage ? 16 : 12;
      const turn = f.age * 0.7;
      for (let i = 0; i < n; i++) bolt(s, f.x, f.y, turn + (i / n) * Math.PI * 2, 150);
      s.events.push({ kind: "volley", x: f.x, y: f.y });
      if (s.foes.length < crowd(s.t)) spawn(s, "drifter", undefined, TELEGRAPH);
    }
  }
  f.x = clamp(f.x + f.vx * dt, f.r, s.w - f.r);
  f.y = clamp(f.y + f.vy * dt, f.r, s.h - f.r);
  if (f.kind !== "warden") pushOut(s, f);
}

const CELL = 48;
const CELLS = Math.ceil(ARENA.max / CELL) ** 2;
const HEAD = new Int32Array(CELLS).fill(-1);
const NEXT = new Int32Array(1024);
const USED = new Int32Array(CELLS);
let used = 0;

function segHit(x0: number, y0: number, x1: number, y1: number, cx: number, cy: number, r: number) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const l2 = dx * dx + dy * dy || 1;
  const u = clamp(((cx - x0) * dx + (cy - y0) * dy) / l2, 0, 1);
  const ex = x0 + dx * u - cx;
  const ey = y0 + dy * u - cy;
  return ex * ex + ey * ey < r * r;
}

export function step(s: Sim, input: Input, dt = STEP) {
  if (s.over) return;
  s.t += dt;
  s.ticks++;
  const p = s.player;

  const phase = Math.floor(s.t / PHASE);
  if (phase > s.phase) {
    s.phase = phase;
    s.events.push({ kind: "phase", phase, title: phaseTitle(phase) });
    if (wardenPhase(phase)) {
      spawn(s, "warden", [s.w / 2 + (p.x < s.w / 2 ? 200 : -200), p.y < s.h / 2 ? s.h - 120 : 120], 1.4);
      s.wardens++;
    }
  }

  const m = len(input.mx, input.my);
  const mx = m > 1 ? input.mx / m : input.mx;
  const my = m > 1 ? input.my / m : input.my;
  const speed = 235;
  p.vx += (mx * speed - p.vx) * Math.min(1, dt * 14);
  p.vy += (my * speed - p.vy) * Math.min(1, dt * 14);
  p.x = clamp(p.x + p.vx * dt, p.r, s.w - p.r);
  p.y = clamp(p.y + p.vy * dt, p.r, s.h - p.r);
  pushOut(s, p);
  p.invuln = Math.max(0, p.invuln - dt);
  p.cool -= dt;
  if (input.fire && p.cool <= 0 && (input.ax || input.ay)) fire(s, input.ax, input.ay);
  if (input.bomb && !s.bombWas && p.bombs > 0) bombNow(s);
  s.bombWas = input.bomb;

  if (s.comboT > 0) {
    s.comboT -= dt;
    if (s.comboT <= 0) {
      s.combo = 0;
      s.mult = 1;
    }
  }

  s.spawnT -= dt;
  const busy = s.foes.some((f) => f.kind === "warden");
  s.formT -= dt;
  if (s.formT <= 0) {
    if (busy) s.formT = 5;
    else {
      formation(s, FORMATIONS[s.formN++ % FORMATIONS.length]);
      s.formT = 24;
    }
  }
  if (s.t > 5) beacons(s, dt);
  if (s.spawnT <= 0) {
    s.spawnT = spawnGap(s.t) * (busy ? 2.2 : 1);
    if (s.foes.length < crowd(s.t)) {
      const kind = pick(s);
      const pack = kind === "hunter" && s.t >= 240 && s.rnd() < 0.35 ? 3 : kind === "drifter" && s.rnd() < 0.3 ? 3 : 1;
      const first = spawn(s, kind);
      for (let i = 1; i < pack; i++) spawn(s, kind, [clamp(first.x + (s.rnd() - 0.5) * 70, 20, s.w - 20), clamp(first.y + (s.rnd() - 0.5) * 70, 20, s.h - 20)]);
    }
  }

  if (len(p.x - s.anchorX, p.y - s.anchorY) > 70) {
    s.anchorX = p.x;
    s.anchorY = p.y;
    s.anchorT = 0;
  } else if (s.t > 15) {
    s.anchorT += dt;
    if (s.anchorT > 3.2) {
      s.anchorT = 0;
      s.mines.push({ x: p.x, y: p.y, fuse: 1.15, r: 72 });
      s.events.push({ kind: "mine", x: p.x, y: p.y });
    }
  }

  for (const f of s.foes) {
    f.age += dt;
    f.flash = Math.max(0, f.flash - dt);
    if (f.wake > 0) {
      f.wake -= dt;
      continue;
    }
    move(s, f, dt);
  }

  const cols = Math.ceil(s.w / CELL);
  const rows = Math.ceil(s.h / CELL);
  for (let u = 0; u < used; u++) HEAD[USED[u]] = -1;
  used = 0;
  const big: Foe[] = [];
  const foes = s.foes;
  for (let j = 0; j < foes.length; j++) {
    const f = foes[j];
    if (f.wake > 0) continue;
    if (f.r > CELL / 2) big.push(f);
    else {
      const i = Math.floor(clamp(f.y, 0, s.h - 1) / CELL) * cols + Math.floor(clamp(f.x, 0, s.w - 1) / CELL);
      if (HEAD[i] < 0) USED[used++] = i;
      NEXT[j] = HEAD[i];
      HEAD[i] = j;
    }
  }
  for (const b of s.shots) {
    const x0 = b.x;
    const y0 = b.y;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.x < -10 || b.x > s.w + 10 || b.y < -10 || b.y > s.h + 10) b.life = 0;
    if (b.life <= 0) continue;
    if (inRock(s, b.x, b.y, 0)) {
      b.life = 0;
      s.events.push({ kind: "chip", x: b.x, y: b.y });
      continue;
    }
    if (!used && !big.length) continue;
    const cx = Math.floor(clamp(b.x, 0, s.w - 1) / CELL);
    const cy = Math.floor(clamp(b.y, 0, s.h - 1) / CELL);
    let hit: Foe | null = null;
    for (const f of big) if (f.hp > 0 && segHit(x0, y0, b.x, b.y, f.x, f.y, f.r + b.r)) hit = f;
    for (let gy = Math.max(0, cy - 1); gy <= Math.min(rows - 1, cy + 1) && !hit; gy++)
      for (let gx = Math.max(0, cx - 1); gx <= Math.min(cols - 1, cx + 1) && !hit; gx++)
        for (let j = HEAD[gy * cols + gx]; j >= 0; j = NEXT[j]) {
          const f = foes[j];
          if (f.hp > 0 && segHit(x0, y0, b.x, b.y, f.x, f.y, f.r + b.r)) {
            hit = f;
            break;
          }
        }
    if (hit) {
      damage(s, hit, 1);
      b.life = 0;
    }
  }
  keep(s.shots, (b) => b.life > 0);

  for (const b of s.bolts) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.x < -10 || b.x > s.w + 10 || b.y < -10 || b.y > s.h + 10) b.life = 0;
    if (b.life > 0 && inRock(s, b.x, b.y, 0)) {
      b.life = 0;
      s.events.push({ kind: "chip", x: b.x, y: b.y });
    }
    if (b.life > 0 && p.invuln <= 0 && len(b.x - p.x, b.y - p.y) < b.r + p.r - 3) {
      b.life = 0;
      hurt(s, b.x - b.vx * 0.05, b.y - b.vy * 0.05);
    }
  }
  keep(s.bolts, (b) => b.life > 0);

  for (const f of s.foes) {
    if (f.hp <= 0 || f.wake > 0) continue;
    if (len(f.x - p.x, f.y - p.y) < f.r + p.r - 2) {
      if (p.invuln > 0) continue;
      hurt(s, f.x, f.y);
      if (RAMS.has(f.kind)) kill(s, f, false);
    }
  }

  for (const mine of s.mines) {
    mine.fuse -= dt;
    if (mine.fuse <= 0) {
      s.events.push({ kind: "boom", x: mine.x, y: mine.y, r: mine.r });
      if (len(p.x - mine.x, p.y - mine.y) < mine.r + p.r) hurt(s, mine.x, mine.y);
      for (const f of s.foes) if (f.hp > 0 && f.wake <= 0 && f.kind !== "warden" && len(f.x - mine.x, f.y - mine.y) < mine.r) kill(s, f, false);
    }
  }
  keep(s.mines, (mine) => mine.fuse > 0);
  keep(s.foes, (f) => f.hp > 0);

  for (const k of s.pickups) {
    k.life -= dt;
    const dx = p.x - k.x;
    const dy = p.y - k.y;
    const d = len(dx, dy) || 1;
    if (d < (k.kind === "shard" ? SHARD_PULL : MAGNET)) k.pulled = true;
    if (k.pulled) {
      const pull = 260 + (MAGNET - Math.min(d, MAGNET)) * 4;
      k.vx = (dx / d) * pull;
      k.vy = (dy / d) * pull;
      k.life = Math.max(k.life, 1);
      k.x += k.vx * dt;
      k.y += k.vy * dt;
    }
    if (d < p.r + 14) {
      k.life = -1;
      if (k.kind === "shard") {
        shard(s, k.x, k.y);
        continue;
      }
      if (k.kind === "hull") p.hull = Math.min(HULL_MAX, p.hull + 1);
      else if (k.kind === "power") p.power = Math.min(POWER_MAX, p.power + 1);
      else p.bombs = Math.min(BOMBS_MAX, p.bombs + 1);
      s.score += 25 * s.mult;
      s.events.push({ kind: "pickup", x: k.x, y: k.y, drop: k.kind });
    } else if (k.life <= 0 && k.kind !== "shard") s.events.push({ kind: "fade", x: k.x, y: k.y });
  }
  keep(s.pickups, (k) => k.life > 0);
}

export function take(s: Sim) {
  const out = s.events;
  s.events = [];
  return out;
}
