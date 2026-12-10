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

export function releaseVelocity(samples: Sample[], max: number, window = 90): [number, number] {
  if (samples.length < 2) return [0, 0];
  const last = samples[samples.length - 1];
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
  pull: SpringFeel;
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
  pull: { omega: TAU * 0.95, zeta: 0.3 },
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
  pull: { omega: 16, zeta: 1 },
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

export type Mode = "home" | "held" | "flying";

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
  flight = 0;

  constructor(public feel: Feel) {}

  get state() {
    if (this.mode !== "home") return this.mode;
    return Math.abs(this.jelly) > 0.004 || Math.abs(this.vJelly) > 0.05 ? "bouncing" : "home";
  }

  grab() {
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
    this.vx = vx;
    this.vy = vy;
    this.spin += vx * f.throwSpin;
    this.vWobX += vy * f.throwWobble;
    this.vWobY -= vx * f.throwWobble;
  }

  shift(dx: number, dy: number) {
    if (this.mode === "held" || (!dx && !dy)) return;
    this.x += dx;
    this.y += dy;
    this.mode = "flying";
    this.flight = this.feel.ramp;
  }

  bump(speed: number) {
    this.vJelly -= (Math.min(speed, 1500) / 1500) * this.feel.pokeJelly;
  }

  poke(side: number) {
    const f = this.feel;
    if (Math.abs(this.jelly) < 0.05) this.axis = Math.PI / 2;
    this.vJelly -= f.pokeJelly;
    this.spin += (side < 0 ? -1 : 1) * f.pokeSpin;
    this.vWobX += f.pokeSpin * 0.08;
  }

  step(dt: number): boolean {
    const f = this.feel;
    if (this.mode === "held") {
      [this.x, this.vx] = springStep(this.x, this.vx, this.tx, f.follow, dt);
      [this.y, this.vy] = springStep(this.y, this.vy, this.ty, f.follow, dt);
    } else {
      this.flight += dt;
      const ramp = f.ramp > 0 ? Math.min(1, this.flight / f.ramp) : 1;
      const pull = { omega: f.pull.omega * ramp * ramp, zeta: f.pull.zeta };
      [this.x, this.vx] = springStep(this.x, this.vx, 0, pull, dt);
      [this.y, this.vy] = springStep(this.y, this.vy, 0, pull, dt);
    }
    const speed = Math.hypot(this.vx, this.vy);
    let stretch = 0;
    if (this.mode !== "home" && speed > 60 && f.stretch > 0) {
      stretch = Math.min(speed * f.stretch, 0.22);
      this.axis = Math.atan2(this.vy, this.vx);
    }
    [this.jelly, this.vJelly] = springStep(this.jelly, this.vJelly, stretch, f.jelly, dt);
    const grown = this.mode === "held" ? 1.12 : this.hover ? 1.08 : 1;
    [this.scale, this.vScale] = springStep(this.scale, this.vScale, grown, f.grow, dt);
    [this.wobX, this.vWobX] = springStep(this.wobX, this.vWobX, 0, f.wobble, dt);
    [this.wobY, this.vWobY] = springStep(this.wobY, this.vWobY, 0, f.wobble, dt);
    this.angle += this.spin * dt;
    this.spin *= Math.exp(-f.spinDecay * dt);
    if (this.mode === "flying" && Math.hypot(this.x, this.y) < 0.5 && speed < 8) {
      this.mode = "home";
      this.x = this.y = this.vx = this.vy = 0;
    }
    const quiet =
      this.mode === "home" &&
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
