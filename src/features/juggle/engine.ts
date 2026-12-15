export const STEP = 1 / 120;
export const GRAVITY = 1.0;
export const APEX = 0.12;
export const MIN_RISE = 0.2;
export const KICK = 0.08;
export const KEEP_VX = 0.2;
export const DRIFT = 0.01;
export const MAX_VX = 0.12;
export const WALL_BOUNCE = 0.5;
export const APEX_GRACE = 0.2;
export const HIT_REACH = 1.6;
export const LAG = 0.06;
export const LEAD = 0.03;
export const LOOSE_GRAVITY = 1.7;
export const HOLD = 1;
export const ENTRY = 1.5;
export const CATCH_LINE = 0.72;
const SPACING = 0.5;
const FIRST_ADDS = [3, 25, 60, 120];

export function addAt(balls: number) {
  if (balls <= FIRST_ADDS.length) return FIRST_ADDS[balls - 1];
  const extra = balls - FIRST_ADDS.length;
  return FIRST_ADDS.at(-1)! + extra * 150 + 50 * extra * (extra + 1);
}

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

export interface Area {
  w: number;
  h: number;
  wall(y: number): number;
}

export interface Ball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  angle: [number, number, number];
  spin: [number, number, number];
  hold: number;
  loose: boolean;
  gone: boolean;
  hits: number;
}

export type Phase = "playing" | "falling" | "done";

export type JuggleEvent =
  | { kind: "juggle"; ball: Ball; juggles: number }
  | { kind: "early"; ball: Ball }
  | { kind: "add"; ball: Ball }
  | { kind: "drop"; ball: Ball }
  | { kind: "bounce"; ball: Ball; speed: number }
  | { kind: "done"; juggles: number };

function reach(b: Ball, x: number, y: number) {
  const ax = b.x - b.vx * LAG;
  const ay = b.y - b.vy * LAG;
  const dx = b.vx * (LAG + LEAD);
  const dy = b.vy * (LAG + LEAD);
  const len = dx * dx + dy * dy;
  const k = len ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len)) : 0;
  return Math.hypot(x - ax - k * dx, y - ay - k * dy);
}

export class Juggle {
  phase: Phase = "playing";
  juggles = 0;
  balls: Ball[] = [];
  time = 0;
  private events: JuggleEvent[] = [];
  private random: () => number;
  private left = 0;

  constructor(
    public area: Area,
    public r: number,
    seed: number,
    firstX: number,
  ) {
    this.random = rng(seed);
    this.spawn(firstX);
  }

  get g() {
    return GRAVITY * this.area.h;
  }

  hit(x: number, y: number) {
    if (this.phase !== "playing") return null;
    const ball = this.at(x, y);
    if (!ball) return null;
    if (!this.ready(ball)) {
      this.events.push({ kind: "early", ball });
      return ball;
    }
    const h = this.area.h;
    const rise = Math.max(MIN_RISE * h, ball.y - APEX * h);
    ball.hold = 0;
    ball.vy = -Math.sqrt(2 * this.g * rise);
    const push = ((ball.x - x) / ball.r) * KICK * h + (this.random() - 0.5) * 2 * DRIFT * h;
    ball.vx = Math.max(-MAX_VX * h, Math.min(MAX_VX * h, ball.vx * KEEP_VX + push));
    ball.spin = this.spinFor();
    ball.hits++;
    this.juggles++;
    this.events.push({ kind: "juggle", ball, juggles: this.juggles });
    if (this.juggles >= addAt(this.balls.length)) this.spawn();
    return ball;
  }

  at(x: number, y: number) {
    let best: Ball | null = null;
    let bestD = Infinity;
    for (const b of this.balls) {
      if (b.loose || b.gone) continue;
      const d = reach(b, x, y) / b.r;
      const score = this.ready(b) ? d : d + 2 * HIT_REACH;
      if (d <= HIT_REACH && score < bestD) {
        best = b;
        bestD = score;
      }
    }
    return best;
  }

  private ready(b: Ball) {
    return b.vy >= -this.g * APEX_GRACE;
  }

  advance(dt: number) {
    this.left += dt;
    while (this.left >= STEP) {
      this.left -= STEP;
      this.tick(STEP);
    }
  }

  drain() {
    const out = this.events;
    this.events = [];
    return out;
  }

  private spinFor(): [number, number, number] {
    const s = () => (this.random() - 0.5) * 7;
    return [s(), s(), s()];
  }

  private arrival(y: number, vy: number, hold: number) {
    const from = y + vy * hold;
    const d = CATCH_LINE * this.area.h - from;
    return hold + (-vy + Math.sqrt(Math.max(0, vy * vy + 2 * this.g * d))) / this.g;
  }

  private holdFor() {
    const period = 2 * Math.sqrt((2 * (CATCH_LINE - APEX) * this.area.h) / this.g);
    const due = this.balls.filter((b) => !b.gone).flatMap((b) => {
      const t = this.arrival(b.y, b.vy, Math.max(0, b.hold));
      return [t, t + period];
    });
    let best = HOLD;
    let bestGap = -1;
    for (let i = 0; i <= 48; i++) {
      const hold = HOLD + (period * i) / 48;
      const t = this.arrival(-this.r, ((ENTRY + 1) * this.r) / hold, hold);
      const gap = Math.min(SPACING, ...due.map((d) => Math.abs(d - t)));
      if (gap > bestGap + 1e-9) {
        bestGap = gap;
        best = hold;
      }
    }
    return best;
  }

  private spawn(x?: number) {
    const r = this.r;
    const hold = this.holdFor();
    const right = Math.max(r, this.area.wall(r) - r);
    let at = x;
    if (at === undefined) {
      let bestGap = -1;
      for (let i = 0; i < 6; i++) {
        const c = r + this.random() * (right - r);
        const gap = Math.min(Infinity, ...this.balls.filter((b) => !b.gone).map((b) => Math.abs(b.x - c)));
        if (gap > bestGap) {
          bestGap = gap;
          at = c;
        }
      }
    }
    const ball: Ball = {
      id: this.balls.length,
      x: Math.max(r, Math.min(right, at!)),
      y: -r,
      vx: 0,
      vy: ((ENTRY + 1) * r) / hold,
      r,
      angle: [this.random() * 6.28, this.random() * 6.28, 0],
      spin: this.spinFor(),
      hold,
      loose: false,
      gone: false,
      hits: 0,
    };
    this.balls.push(ball);
    this.events.push({ kind: "add", ball });
  }

  private tick(dt: number) {
    this.time += dt;
    const { h } = this.area;
    for (const b of this.balls) {
      if (b.gone) continue;
      if (b.hold > 0 && !b.loose) b.hold -= dt;
      else b.vy += this.g * dt * (b.loose ? LOOSE_GRAVITY : 1);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      for (let k = 0; k < 3; k++) b.angle[k] += b.spin[k] * dt;
      if (b.x - b.r < 0 && b.vx < 0) this.bounce(b, b.r);
      const wall = this.area.wall(b.y);
      if (b.x + b.r > wall && b.vx > 0) this.bounce(b, wall - b.r);
      if (b.y - b.r > h) {
        b.gone = true;
        if (this.phase === "playing") this.drop(b);
      }
    }
    if (this.phase === "falling" && this.balls.every((b) => b.gone)) {
      this.phase = "done";
      this.events.push({ kind: "done", juggles: this.juggles });
    }
  }

  private bounce(b: Ball, x: number) {
    const speed = Math.abs(b.vx);
    b.x = x;
    b.vx = -b.vx * WALL_BOUNCE;
    b.spin[2] *= -1;
    this.events.push({ kind: "bounce", ball: b, speed: speed / this.area.h });
  }

  private drop(ball: Ball) {
    this.phase = "falling";
    this.events.push({ kind: "drop", ball });
    for (const b of this.balls) {
      if (b.gone) continue;
      b.loose = true;
      b.vy = Math.max(b.vy * 0.25, 0);
      b.vx *= 0.6;
    }
  }
}
