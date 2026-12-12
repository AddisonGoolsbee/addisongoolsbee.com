export interface RopeConfig {
  segments: number;
  length: number;
  threshold: number;
  maxSlack: number;
  gravity?: number;
  handleMass?: number;
  breeze?: number;
}

export const H = 1 / 120;
const DAMPING = 0.992;
const ITERATIONS = 12;
const BRUSH_RADIUS = 24;
const BEND = 1.75;

export class Rope {
  readonly n: number;
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly px: Float64Array;
  readonly py: Float64Array;
  length: number;
  threshold: number;
  maxSlack: number;
  gravity: number;
  pull = { x: 0, y: 1 };
  handleMass: number;
  breeze: number;
  anchorX: number;
  anchorY: number;
  slack = 0;
  slackV = 0;
  lift = 0;
  liftV = 0;
  liftTarget = 0;
  held = -1;
  holdX = 0;
  holdY = 0;
  time = 0;
  private armed = true;
  private carry = 0;

  constructor(config: RopeConfig, anchorX: number, anchorY = 0) {
    this.n = config.segments;
    this.length = config.length;
    this.threshold = config.threshold;
    this.maxSlack = config.maxSlack;
    this.gravity = config.gravity ?? 1800;
    this.handleMass = config.handleMass ?? 3;
    this.breeze = config.breeze ?? 1;
    this.anchorX = anchorX;
    this.anchorY = anchorY;
    const count = this.n + 1;
    this.x = new Float64Array(count);
    this.y = new Float64Array(count);
    this.px = new Float64Array(count);
    this.py = new Float64Array(count);
    for (let i = 0; i < count; i++) {
      this.x[i] = this.px[i] = anchorX;
      this.y[i] = this.py[i] = anchorY + (this.length * i) / this.n;
    }
  }

  get segment() {
    return (this.length + this.slack) / this.n;
  }

  get tension() {
    return Math.max(0, this.slack / this.threshold);
  }

  tip() {
    const n = this.n;
    return { x: this.x[n], y: this.y[n], angle: Math.atan2(this.x[n - 1] - this.x[n], this.y[n] - this.y[n - 1]) };
  }

  moveAnchor(x: number, y = this.anchorY) {
    const dx = x - this.anchorX;
    const dy = y - this.anchorY;
    if (!dx && !dy) return;
    for (let i = 0; i <= this.n; i++) {
      this.x[i] += dx;
      this.y[i] += dy;
      this.px[i] += dx;
      this.py[i] += dy;
    }
    this.anchorX = x;
    this.anchorY = y;
  }

  nearest(x: number, y: number) {
    let index = 1;
    let best = Infinity;
    for (let i = 1; i <= this.n; i++) {
      const d = Math.hypot(this.x[i] - x, this.y[i] - y);
      if (d < best) {
        best = d;
        index = i;
      }
    }
    return { index, distance: best };
  }

  grab(index: number, x: number, y: number) {
    this.held = Math.max(1, Math.min(this.n, index));
    this.holdX = x;
    this.holdY = y;
  }

  moveHold(x: number, y: number) {
    this.holdX = x;
    this.holdY = y;
  }

  release() {
    this.held = -1;
  }

  kick(vx: number, vy: number) {
    const speed = Math.hypot(vx, vy);
    const k = speed > 1500 ? 1500 / speed : 1;
    for (let i = Math.max(1, this.n - 2); i <= this.n; i++) {
      if (i === this.held) continue;
      const w = (i - this.n + 3) / 3;
      this.px[i] -= vx * k * H * w;
      this.py[i] -= vy * k * H * w;
    }
  }

  brush(x: number, y: number, vx: number, vy: number) {
    if (this.held >= 0) return;
    const speed = Math.hypot(vx, vy);
    const scale = speed > 2400 ? 2400 / speed : 1;
    for (let i = 1; i <= this.n; i++) {
      const d = Math.hypot(this.x[i] - x, this.y[i] - y);
      if (d > BRUSH_RADIUS) continue;
      const k = (1 - d / BRUSH_RADIUS) * 0.55 * H * scale;
      this.px[i] -= vx * k;
      this.py[i] -= vy * k * 0.4;
    }
  }

  step(dt: number) {
    this.carry = Math.min(this.carry + dt, 0.1);
    let triggered = false;
    while (this.carry >= H) {
      this.carry -= H;
      triggered = this.substep() || triggered;
    }
    return triggered;
  }

  private invMass(i: number) {
    if (i === 0 || i === this.held) return 0;
    return i === this.n ? 1 / this.handleMass : 1;
  }

  private substep() {
    const { n, x, y, px, py } = this;
    this.time += H;

    this.liftV += (-90 * (this.lift - this.liftTarget) - 16 * this.liftV) * H;
    this.lift += this.liftV * H;

    let triggered = false;
    if (this.held >= 0) {
      const share = this.held / n;
      const reach = Math.hypot(this.holdX - this.anchorX, this.holdY - this.anchorY + this.lift);
      const need = Math.max(0, reach / share - this.length);
      const target = this.maxSlack * (1 - Math.exp(-need / this.maxSlack));
      this.slackV = (target - this.slack) / H;
      this.slack = target;
      if (this.armed && this.slack >= this.threshold) {
        this.armed = false;
        triggered = true;
      }
    } else {
      this.slackV += (-520 * this.slack - 9 * this.slackV) * H;
      this.slack += this.slackV * H;
      if (!this.armed && this.slack < this.threshold * 0.3) this.armed = true;
    }
    if (this.slack < 0) {
      this.slack = 0;
      if (this.slackV < 0) this.slackV = 0;
    }

    x[0] = px[0] = this.anchorX;
    y[0] = py[0] = this.anchorY - this.lift;

    const h2 = H * H;
    const t = this.time;
    for (let i = 1; i <= n; i++) {
      const vx = (x[i] - px[i]) * DAMPING;
      const vy = (y[i] - py[i]) * DAMPING;
      px[i] = x[i];
      py[i] = y[i];
      const sway = this.breeze * (i / n) * (26 * Math.sin(t * 1.3 + i * 0.32) + 14 * Math.sin(t * 0.47 + 1.7));
      x[i] += vx + (sway + this.gravity * this.pull.x) * h2;
      y[i] += vy + this.gravity * this.pull.y * h2;
    }

    if (this.held >= 0) {
      const share = this.held / n;
      const reach = (this.length + this.slack) * share;
      let hx = this.holdX - x[0];
      let hy = this.holdY - y[0];
      const d = Math.hypot(hx, hy);
      if (d > reach && d > 0) {
        hx *= reach / d;
        hy *= reach / d;
      }
      x[this.held] = x[0] + hx;
      y[this.held] = y[0] + hy;
    }

    const seg = this.segment;
    for (let k = 0; k < ITERATIONS; k++) {
      for (let i = 0; i < n; i++) {
        const j = i + 1;
        const wi = this.invMass(i);
        const wj = this.invMass(j);
        const w = wi + wj;
        if (!w) continue;
        const dx = x[j] - x[i];
        const dy = y[j] - y[i];
        const d = Math.hypot(dx, dy) || 1e-6;
        const diff = (d - seg) / d / w;
        x[i] += dx * diff * wi;
        y[i] += dy * diff * wi;
        x[j] -= dx * diff * wj;
        y[j] -= dy * diff * wj;
      }
      for (let i = 0; i < n - 1; i++) {
        const j = i + 2;
        const wi = this.invMass(i);
        const wj = this.invMass(j);
        const w = wi + wj;
        const dx = x[j] - x[i];
        const dy = y[j] - y[i];
        const d = Math.hypot(dx, dy) || 1e-6;
        if (!w || d >= seg * BEND) continue;
        const diff = ((d - seg * BEND) / d / w) * 0.25;
        x[i] += dx * diff * wi;
        y[i] += dy * diff * wi;
        x[j] -= dx * diff * wj;
        y[j] -= dy * diff * wj;
      }
    }
    for (let i = 1; i <= n; i++) y[i] = Math.max(y[i], y[0]);
    return triggered;
  }
}
