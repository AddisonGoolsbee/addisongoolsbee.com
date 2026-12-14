export const STEP = 1 / 120;
export const GRAVITY = 1.9;
export const APEX = 0.1;
export const MIN_RISE = 0.16;
export const KICK = 0.42;
export const MAX_VX = 0.55;
export const WALL_BOUNCE = 0.7;
export const APEX_GRACE = 0.12;
export const HIT_REACH = 1.15;
export const LOOSE_GRAVITY = 1.7;
const FIRST_ADDS = [3, 8, 15, 26, 40, 60, 84, 112];

export function addAt(balls: number) {
  if (balls <= FIRST_ADDS.length) return FIRST_ADDS[balls - 1];
  const extra = balls - FIRST_ADDS.length;
  return FIRST_ADDS.at(-1)! + extra * 28 + 2 * extra * (extra + 1);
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
    if (ball.vy < -this.g * APEX_GRACE) {
      this.events.push({ kind: "early", ball });
      return ball;
    }
    const h = this.area.h;
    const rise = Math.max(MIN_RISE * h, ball.y - APEX * h);
    ball.vy = -Math.sqrt(2 * this.g * rise);
    const push = ((ball.x - x) / ball.r) * KICK * h + (this.random() - 0.5) * 0.08 * h;
    ball.vx = Math.max(-MAX_VX * h, Math.min(MAX_VX * h, ball.vx * 0.35 + push));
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
      const d = Math.hypot(x - b.x, y - b.y);
      if (d <= b.r * HIT_REACH && d < bestD) {
        best = b;
        bestD = d;
      }
    }
    return best;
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

  private spawn(x?: number) {
    const r = this.r;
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
      vy: 0.12 * this.area.h,
      r,
      angle: [this.random() * 6.28, this.random() * 6.28, 0],
      spin: this.spinFor(),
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
      b.vy += this.g * dt * (b.loose ? LOOSE_GRAVITY : 1);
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
