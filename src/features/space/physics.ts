import { sfx } from "../../engine/sound";

export interface SpringFeel {
  omega: number;
  zeta: number;
}

export function springStep(x: number, v: number, target: number, feel: SpringFeel, dt: number): [number, number] {
  const { omega: w, zeta } = feel;
  const y = x - target;
  if (w <= 0) return [x + v * dt, v];
  if (zeta >= 1) {
    const b = v + w * y;
    const e = Math.exp(-w * dt);
    return [target + (y + b * dt) * e, (b - w * (y + b * dt)) * e];
  }
  const wd = w * Math.sqrt(1 - zeta * zeta);
  const b = (v + zeta * w * y) / wd;
  const e = Math.exp(-zeta * w * dt);
  const c = Math.cos(wd * dt);
  const s = Math.sin(wd * dt);
  const pos = y * c + b * s;
  return [target + e * pos, e * (-zeta * w * pos + wd * (b * c - y * s))];
}

export interface Sample {
  x: number;
  y: number;
  t: number;
}

export function releaseVelocity(samples: Sample[], max: number, now: number, window = 90, stale = 160): [number, number] {
  if (samples.length < 2) return [0, 0];
  const last = samples[samples.length - 1];
  if (now - last.t > stale) return [0, 0];
  let first = samples[samples.length - 2];
  for (let i = samples.length - 2; i >= 0 && last.t - samples[i].t <= window; i--) first = samples[i];
  const dt = (last.t - first.t) / 1000;
  if (dt <= 0) return [0, 0];
  const vx = (last.x - first.x) / dt;
  const vy = (last.y - first.y) / dt;
  const speed = Math.hypot(vx, vy);
  const k = speed > max ? max / speed : 1;
  return [vx * k, vy * k];
}

export interface Feel {
  fling: number;
  drag: number;
  pull: SpringFeel;
  nudge: SpringFeel;
  ramp: number;
  follow: SpringFeel;
  grow: SpringFeel;
  jelly: SpringFeel;
  wobble: SpringFeel;
  spinDecay: number;
  stretch: number;
  pokeJelly: number;
  pokeSpin: number;
  throwSpin: number;
  throwWobble: number;
}

const TAU = Math.PI * 2;

export const lively: Feel = {
  fling: 1,
  drag: 1.4,
  pull: { omega: TAU * 0.95, zeta: 0.3 },
  nudge: { omega: 15, zeta: 1 },
  ramp: 0.32,
  follow: { omega: 38, zeta: 0.55 },
  grow: { omega: TAU * 2.4, zeta: 0.35 },
  jelly: { omega: TAU * 3.1, zeta: 0.14 },
  wobble: { omega: TAU * 1.3, zeta: 0.22 },
  spinDecay: 1.4,
  stretch: 1 / 3200,
  pokeJelly: 4.5,
  pokeSpin: 7,
  throwSpin: 0.005,
  throwWobble: 0.0016,
};

export const calm: Feel = {
  fling: 0,
  drag: 12,
  pull: { omega: 16, zeta: 1 },
  nudge: { omega: 30, zeta: 1 },
  ramp: 0,
  follow: { omega: 60, zeta: 1 },
  grow: { omega: 24, zeta: 1 },
  jelly: { omega: 30, zeta: 1 },
  wobble: { omega: 20, zeta: 1 },
  spinDecay: 8,
  stretch: 0,
  pokeJelly: 2.2,
  pokeSpin: 2,
  throwSpin: 0.001,
  throwWobble: 0,
};

export type Mode = "home" | "gliding" | "held" | "flying" | "nudging" | "rest";

export interface Limits {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

const REST_SPEED = 14;
const BOUNCE = 0.55;

export class Toy {
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  tx = 0;
  ty = 0;
  scale = 1;
  vScale = 0;
  jelly = 0;
  vJelly = 0;
  axis = Math.PI / 2;
  spin = 0;
  angle = 0;
  wobX = 0;
  vWobX = 0;
  wobY = 0;
  vWobY = 0;
  mode: Mode = "home";
  hover = false;
  swell = 0;
  flight = 0;
  limits: Limits | null = null;
  voice = "";

  constructor(public feel: Feel) {}

  get free() {
    return this.mode !== "home" && this.mode !== "gliding";
  }

  get pinned() {
    return this.mode !== "held" && this.mode !== "flying";
  }

  get state() {
    if (!this.pinned) return this.mode;
    return Math.abs(this.jelly) > 0.004 || Math.abs(this.vJelly) > 0.05 ? "bouncing" : this.mode;
  }

  grab() {
    sfx("toy.grab", { kind: this.voice });
    this.mode = "held";
    this.tx = this.x;
    this.ty = this.y;
  }

  hold(x: number, y: number) {
    this.tx = x;
    this.ty = y;
  }

  release(vx: number, vy: number) {
    const f = this.feel;
    this.mode = "flying";
    this.flight = 0;
    this.vx = vx * f.fling;
    this.vy = vy * f.fling;
    sfx("toy.throw", { kind: this.voice, speed: Math.hypot(this.vx, this.vy) });
    this.spin += this.vx * f.throwSpin;
    this.vWobX += this.vy * f.throwWobble;
    this.vWobY -= this.vx * f.throwWobble;
  }

  nudge(x: number, y: number) {
    this.mode = "nudging";
    this.tx = x;
    this.ty = y;
  }

  restsAt() {
    if (this.mode !== "flying") return { x: this.x, y: this.y };
    const k = this.feel.drag > 0 ? 1 / this.feel.drag : 0;
    return { x: this.x + this.vx * k, y: this.y + this.vy * k };
  }

  recall() {
    if (!this.free) return;
    this.mode = "gliding";
    this.flight = 0;
    this.vx = this.vy = 0;
  }

  shift(dx: number, dy: number) {
    if (this.free || (!dx && !dy)) return;
    this.x += dx;
    this.y += dy;
    this.mode = "gliding";
    this.flight = this.feel.ramp;
  }

  contain() {
    const l = this.limits;
    if (!l) return false;
    let hit = false;
    if (this.x < l.minX || this.x > l.maxX) {
      this.x = Math.min(Math.max(this.x, l.minX), l.maxX);
      this.vx = (this.x === l.minX ? 1 : -1) * Math.abs(this.vx) * BOUNCE;
      hit = true;
    }
    if (this.y < l.minY || this.y > l.maxY) {
      this.y = Math.min(Math.max(this.y, l.minY), l.maxY);
      this.vy = (this.y === l.minY ? 1 : -1) * Math.abs(this.vy) * BOUNCE;
      hit = true;
    }
    return hit;
  }

  bump(speed: number) {
    this.vJelly -= (Math.min(speed, 1500) / 1500) * this.feel.pokeJelly;
  }

  poke(side: number) {
    sfx("toy.poke", { kind: this.voice });
    const f = this.feel;
    if (Math.abs(this.jelly) < 0.05) this.axis = Math.PI / 2;
    this.vJelly -= f.pokeJelly;
    this.spin += (side < 0 ? -1 : 1) * f.pokeSpin;
    this.vWobX += f.pokeSpin * 0.08;
  }

  shake(level: number) {
    const f = this.feel;
    this.vJelly -= f.pokeJelly * 0.3 * level;
    this.vWobX += f.pokeSpin * 0.05 * level * (level % 2 ? 1 : -1);
    this.vWobY += f.pokeSpin * 0.04 * level;
  }

  private move(dt: number) {
    const f = this.feel;
    if (this.mode === "held") {
      [this.x, this.vx] = springStep(this.x, this.vx, this.tx, f.follow, dt);
      [this.y, this.vy] = springStep(this.y, this.vy, this.ty, f.follow, dt);
    } else if (this.mode === "flying") {
      this.flight += dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      const k = Math.exp(-f.drag * dt);
      this.vx *= k;
      this.vy *= k;
      if (this.contain()) {
        const speed = Math.hypot(this.vx, this.vy) / BOUNCE;
        this.bump(speed);
        if (speed > 80) sfx("toy.bump", { kind: this.voice, speed });
      }
      if (this.flight > 0.1 && Math.hypot(this.vx, this.vy) < REST_SPEED) {
        this.mode = "rest";
        this.vx = this.vy = 0;
      }
    } else if (this.mode === "nudging") {
      [this.x, this.vx] = springStep(this.x, this.vx, this.tx, f.nudge, dt);
      [this.y, this.vy] = springStep(this.y, this.vy, this.ty, f.nudge, dt);
      if (Math.hypot(this.x - this.tx, this.y - this.ty) < 0.5 && Math.hypot(this.vx, this.vy) < 8) {
        this.mode = "rest";
        this.x = this.tx;
        this.y = this.ty;
        this.vx = this.vy = 0;
      }
    } else if (this.mode === "gliding") {
      this.flight += dt;
      const ramp = f.ramp > 0 ? Math.min(1, this.flight / f.ramp) : 1;
      const pull = { omega: f.pull.omega * ramp * ramp, zeta: f.pull.zeta };
      [this.x, this.vx] = springStep(this.x, this.vx, 0, pull, dt);
      [this.y, this.vy] = springStep(this.y, this.vy, 0, pull, dt);
      if (Math.hypot(this.x, this.y) < 0.5 && Math.hypot(this.vx, this.vy) < 8) {
        this.mode = "home";
        this.x = this.y = this.vx = this.vy = 0;
      }
    }
  }

  step(dt: number): boolean {
    const f = this.feel;
    this.move(dt);
    const speed = Math.hypot(this.vx, this.vy);
    let stretch = 0;
    if (this.mode !== "home" && this.mode !== "rest" && speed > 60 && f.stretch > 0) {
      stretch = Math.min(speed * f.stretch, 0.22);
      this.axis = Math.atan2(this.vy, this.vx);
    }
    [this.jelly, this.vJelly] = springStep(this.jelly, this.vJelly, stretch, f.jelly, dt);
    const grown = (this.mode === "held" ? 1.12 : this.hover ? 1.08 : 1) * (1 + this.swell);
    [this.scale, this.vScale] = springStep(this.scale, this.vScale, grown, f.grow, dt);
    [this.wobX, this.vWobX] = springStep(this.wobX, this.vWobX, 0, f.wobble, dt);
    [this.wobY, this.vWobY] = springStep(this.wobY, this.vWobY, 0, f.wobble, dt);
    this.angle += this.spin * dt;
    this.spin *= Math.exp(-f.spinDecay * dt);
    const quiet =
      (this.mode === "home" || this.mode === "rest") &&
      Math.abs(this.scale - grown) < 0.001 &&
      Math.abs(this.vScale) < 0.01 &&
      Math.abs(this.jelly) < 0.001 &&
      Math.abs(this.vJelly) < 0.01 &&
      Math.abs(this.wobX) + Math.abs(this.wobY) < 0.001 &&
      Math.abs(this.vWobX) + Math.abs(this.vWobY) < 0.01 &&
      Math.abs(this.spin) < 0.01;
    if (quiet) {
      this.scale = grown;
      this.jelly = this.wobX = this.wobY = this.spin = 0;
      this.vScale = this.vJelly = this.vWobX = this.vWobY = 0;
    }
    return !quiet;
  }
}
