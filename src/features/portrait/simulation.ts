import type { FacetSet } from "./sampler";
import { rgb } from "../../palette";
import { STAGE } from "../../engine/physics2d/layers";
import type { ParticleField } from "../../engine/physics2d/stage";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Ledge {
  y: number;
  x0: number;
  x1: number;
}

export const STATIC_STRIDE = 11;
export const DYN_STRIDE = 6;

export const IDLE = 0;
export const HOME = 1;
export const FLY = 3;
export const RETURN = 4;
export const FADE = 5;
export const REST = 6;
export const FALL = 7;
export const BURST = 8;

const BURST_HOLD = 0.95;
const BURST_FADE = 2.4;
const BURST_JOLT = 2.8;
const LINGER = 1.75;
const EASE_HOME = 1.3;

const PALETTE = (["gold", "go", "paper", "turquoise", "berry", "crystal", "portal"] as const).map(rgb);

const BIN = 8;
const PILE_MAX = 26;
const TAU = Math.PI * 2;

const smooth = (s: number) => s * s * (3 - 2 * s);
const backOut = (s: number) => {
  const c = 1.4;
  const u = s - 1;
  return 1 + (c + 1) * u * u * u + c * u * u;
};
const wrap = (a: number) => a - TAU * Math.round(a / TAU);

export interface SimOptions {
  portraitCap: number;
  looseCount: number;
  random?: () => number;
}

export class PortraitSim {
  readonly portraitCap: number;
  readonly looseCount: number;
  readonly capacity: number;
  readonly staticData: Float32Array;
  readonly dyn: Float32Array;
  staticDirty = true;
  portraitCount = 0;
  portraitActive = 0;
  hideOddLoose = false;
  calm = false;
  fleeting = false;
  t = 0;
  rect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  viewW = 0;
  viewH = 0;
  readonly mode: Uint8Array;
  x: Float32Array;
  y: Float32Array;
  vx: Float32Array;
  vy: Float32Array;
  field: ParticleField | null = null;
  readonly ang: Float32Array;
  readonly va: Float32Array;
  readonly flip: Float32Array;
  readonly vf: Float32Array;
  readonly lift: Float32Array;
  readonly scale: Float32Array;
  readonly hu: Float32Array;
  readonly hv: Float32Array;
  readonly callAt: Float64Array;
  readonly t0: Float64Array;
  readonly dur: Float32Array;
  readonly seed: Float32Array;
  readonly air: Float32Array;
  readonly size: Float32Array;
  readonly ledgeOf: Int8Array;
  readonly binOf: Int16Array;
  readonly ox: Float32Array;
  readonly oy: Float32Array;
  readonly oa: Float32Array;
  readonly of: Float32Array;
  private heat = 0;
  private holdUntil = 0;
  private ledges: (Ledge | null)[] = [null, null];
  private piles: Float32Array[] = [new Float32Array(0), new Float32Array(0)];
  private rand: () => number;
  private n = 1;
  private nextLoose = 0;

  constructor(opts: SimOptions) {
    this.portraitCap = opts.portraitCap;
    this.looseCount = opts.looseCount;
    this.capacity = opts.portraitCap + opts.looseCount;
    this.rand = opts.random ?? Math.random;
    const c = this.capacity;
    this.staticData = new Float32Array(c * STATIC_STRIDE);
    this.dyn = new Float32Array(c * DYN_STRIDE);
    this.mode = new Uint8Array(c);
    this.x = new Float32Array(c);
    this.y = new Float32Array(c);
    this.vx = new Float32Array(c);
    this.vy = new Float32Array(c);
    this.ang = new Float32Array(c);
    this.va = new Float32Array(c);
    this.flip = new Float32Array(c);
    this.vf = new Float32Array(c);
    this.lift = new Float32Array(c);
    this.scale = new Float32Array(c);
    this.hu = new Float32Array(c);
    this.hv = new Float32Array(c);
    this.callAt = new Float64Array(c);
    this.t0 = new Float64Array(c);
    this.dur = new Float32Array(c);
    this.seed = new Float32Array(c);
    this.air = new Float32Array(c);
    this.size = new Float32Array(c);
    this.ledgeOf = new Int8Array(c).fill(-1);
    this.binOf = new Int16Array(c);
    this.ox = new Float32Array(c);
    this.oy = new Float32Array(c);
    this.oa = new Float32Array(c);
    this.of = new Float32Array(c);
    for (let i = 0; i < c; i++) {
      this.seed[i] = this.rand() * TAU;
      this.air[i] = 0.75 + 0.5 * this.rand();
    }
  }

  attach(field: ParticleField) {
    field.x.set(this.x);
    field.y.set(this.y);
    field.vx.set(this.vx);
    field.vy.set(this.vy);
    this.x = field.x;
    this.y = field.y;
    this.vx = field.vx;
    this.vy = field.vy;
    this.field = field;
    field.gravityScale = this.gravity / STAGE.gravity;
  }

  get looseStart() {
    return this.portraitCap;
  }

  get gravity() {
    return 980 * this.n;
  }

  homeX(i: number) {
    return this.rect.x + this.hu[i] * this.rect.w;
  }

  homeY(i: number) {
    return this.rect.y + this.hv[i] * this.rect.w;
  }

  setView(w: number, h: number) {
    const dy = h - this.viewH;
    this.viewW = w;
    this.viewH = h;
    this.n = Math.min(1.25, Math.max(0.55, h / 900));
    if (this.field) this.field.gravityScale = this.gravity / STAGE.gravity;
    this.ledges[0] = { y: h, x0: -40, x1: w + 40 };
    const bins = Math.ceil((w + 80) / BIN) + 1;
    if (this.piles[0].length !== bins) this.rebuildPile(0, bins);
    if (dy !== 0) {
      for (let i = this.looseStart; i < this.capacity; i++) {
        if (this.mode[i] === REST && this.ledgeOf[i] === 0) this.y[i] += dy;
      }
    }
  }

  setRect(r: Rect): boolean {
    const o = this.rect;
    if (Math.abs(o.x - r.x) < 0.25 && Math.abs(o.y - r.y) < 0.25 && Math.abs(o.w - r.w) < 0.25 && Math.abs(o.h - r.h) < 0.25) {
      return false;
    }
    this.rect = { ...r };
    for (let i = 0; i < this.portraitCount; i++) {
      if (this.mode[i] === HOME) {
        this.x[i] = this.homeX(i);
        this.y[i] = this.homeY(i);
      }
    }
    return true;
  }

  setLedge(l: Ledge | null): boolean {
    const o = this.ledges[1];
    const same = o && l && Math.abs(o.y - l.y) < 0.5 && Math.abs(o.x0 - l.x0) < 0.5 && Math.abs(o.x1 - l.x1) < 0.5;
    if (same || (!o && !l)) return false;
    this.ledges[1] = l ? { ...l } : null;
    if (this.calm && o && l) {
      for (let i = this.looseStart; i < this.capacity; i++) {
        if (this.mode[i] !== REST || this.ledgeOf[i] !== 1) continue;
        this.x[i] = l.x0 + ((this.x[i] - o.x0) / (o.x1 - o.x0 || 1)) * (l.x1 - l.x0);
        this.y[i] += l.y - o.y;
      }
      return true;
    }
    for (let i = this.looseStart; i < this.capacity; i++) {
      if (this.mode[i] !== REST || this.ledgeOf[i] !== 1) continue;
      if (this.calm) this.settle(i, 0);
      else this.knock(i, (this.rand() - 0.5) * 60, -40 * this.rand());
    }
    this.piles[1] = l ? new Float32Array(Math.ceil((l.x1 - l.x0) / BIN) + 1) : new Float32Array(0);
    return true;
  }

  private rebuildPile(k: number, bins: number) {
    this.piles[k] = new Float32Array(bins);
  }

  private writeStatic(i: number, shape: ArrayLike<number>, so: number, r: number, g: number, b: number) {
    const o = i * STATIC_STRIDE;
    const s = this.staticData;
    for (let k = 0; k < 8; k++) s[o + k] = shape[so + k];
    s[o + 8] = r;
    s[o + 9] = g;
    s[o + 10] = b;
    this.staticDirty = true;
  }

  assemble(f: FacetSet) {
    const N = Math.min(f.count, this.portraitCap);
    for (let i = 0; i < N; i++) {
      this.writeStatic(i, f.shape, i * 8, f.color[i * 3], f.color[i * 3 + 1], f.color[i * 3 + 2]);
      this.hu[i] = f.home[i * 2];
      this.hv[i] = f.home[i * 2 + 1];
      this.scale[i] = 1;
      this.mode[i] = HOME;
      this.x[i] = this.homeX(i);
      this.y[i] = this.homeY(i);
    }
    this.portraitCount = N;
  }

  explode() {
    if (this.calm || !this.portraitCount) return;
    const r = this.rand;
    const n = this.portraitCount;
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < n; i++) {
      cx += this.homeX(i);
      cy += this.homeY(i);
    }
    cx /= n;
    cy /= n;
    let spread = 0;
    for (let i = 0; i < n; i++) spread += Math.hypot(this.homeX(i) - cx, this.homeY(i) - cy);
    const reach = (spread / n) * 1.2 || 1;
    const w = this.rect.w || 1;
    this.heat = 1;
    this.holdUntil = this.t + BURST_HOLD;
    for (let i = 0; i < n; i++) {
      const m = this.mode[i];
      if (m !== HOME && m !== RETURN && m !== BURST && m !== FLY) continue;
      if (m === RETURN) this.freezeReturn(i);
      if (m === HOME || m === RETURN) {
        this.vx[i] = 0;
        this.vy[i] = 0;
        this.va[i] = 0;
        this.vf[i] = 0;
      }
      this.ang[i] = wrap(this.ang[i]);
      this.flip[i] = wrap(this.flip[i]);
      const dx = this.homeX(i) - cx;
      const dy = this.homeY(i) - cy;
      const a = Math.hypot(dx, dy) > 1 ? Math.atan2(dy, dx) + (r() - 0.5) * 0.5 : r() * TAU;
      const d = (0.4 + 0.75 * r()) * reach;
      this.ox[i] = (Math.cos(a) * d) / w;
      this.oy[i] = (Math.sin(a) * d - 0.25 * reach * r()) / w;
      this.oa[i] = (r() - 0.5) * 4;
      this.of[i] = (r() < 0.5 ? -1 : 1) * (0.3 + 0.6 * r());
      this.field?.kill(i);
      this.mode[i] = BURST;
      this.vx[i] += this.ox[i] * BURST_JOLT * w;
      this.vy[i] += this.oy[i] * BURST_JOLT * w;
    }
    this.knockAll(0.5);
  }

  gust(px: number, py: number, mvx: number, mvy: number) {
    const speed = Math.hypot(mvx, mvy);
    if (speed < 30) return 0;
    const R = Math.min(150, 48 + 0.05 * speed);
    const R2 = R * R;
    const r = this.rand;
    const ux = mvx / speed;
    const uy = mvy / speed;
    const push = Math.min(speed, 2500);
    let hit = 0;
    for (let i = 0; i < this.capacity; i++) {
      const m = this.mode[i];
      if (m === IDLE || m === FADE) continue;
      const loose = i >= this.looseStart;
      if (!loose && i >= this.portraitCount) continue;
      let x = this.x[i];
      let y = this.y[i];
      if (m === RETURN) {
        const e = smooth(Math.min(1, (this.t - this.t0[i]) / this.dur[i]));
        x += (this.homeX(i) - x) * e;
        y += (this.homeY(i) - y) * e;
      }
      const dx = x - px;
      const dy = y - py;
      const d2 = dx * dx + dy * dy;
      if (d2 > R2) continue;
      const d = Math.sqrt(d2) || 1;
      let f = 1 - d / R;
      f *= f;
      const ivx = ((dx / d) * 0.25 + ux * 0.45) * push * f;
      const ivy = ((dy / d) * 0.25 + uy * 0.45) * push * f - (90 + 0.15 * push) * this.n * f;
      hit++;
      if (loose) {
        this.knock(i, ivx, ivy);
        continue;
      }
      if (m === FLY || m === BURST) {
        this.vx[i] += ivx;
        this.vy[i] += ivy;
        if (m === BURST) continue;
      } else {
        if (m === RETURN) this.freezeReturn(i);
        this.kick(i, ivx, ivy);
      }
      this.mode[i] = FLY;
      this.callAt[i] = Math.max(this.callAt[i], this.t + (0.18 + 0.35 * r()) * LINGER);
      this.dur[i] = (0.45 + 0.3 * r()) * EASE_HOME;
    }
    return hit;
  }

  puff(px: number, py: number) {
    const R = 80;
    let hit = 0;
    const r = this.rand;
    for (let i = 0; i < this.capacity; i++) {
      const m = this.mode[i];
      if (m !== HOME && m !== REST && m !== FLY && m !== FALL && m !== BURST) continue;
      const loose = i >= this.looseStart;
      if (!loose && i >= this.portraitCount) continue;
      const dx = this.x[i] - px;
      const dy = this.y[i] - py;
      const d = Math.hypot(dx, dy);
      if (d > R) continue;
      const f = 1 - d / R;
      const ivx = (dx / (d || 1)) * 220 * f;
      const ivy = -(260 + 200 * r()) * this.n * f;
      hit++;
      if (loose) {
        this.knock(i, ivx, ivy);
        continue;
      }
      if (m === FLY || m === BURST) {
        this.vx[i] += ivx;
        this.vy[i] += ivy;
      } else {
        this.kick(i, ivx, ivy);
        this.mode[i] = FLY;
        this.callAt[i] = this.t + (0.25 + 0.3 * r()) * LINGER;
        this.dur[i] = (0.5 + 0.3 * r()) * EASE_HOME;
      }
    }
    return hit;
  }

  private brush(f: ParticleField) {
    const { x: rx, y: ry, w: rw, h: rh } = this.rect;
    for (const { body, vx, vy } of f.movers) {
      if (body.isStatic) continue;
      const b = body.bounds;
      if (b.max.x < rx || b.min.x > rx + rw || b.max.y < ry || b.min.y > ry + rh) continue;
      const push = 60 + 0.35 * Math.hypot(vx, vy);
      for (let i = 0; i < this.portraitCount; i++) {
        const m = this.mode[i];
        if (m !== HOME && m !== RETURN) continue;
        let x = this.homeX(i);
        let y = this.homeY(i);
        if (m === RETURN) {
          const e = smooth(Math.min(1, (this.t - this.t0[i]) / this.dur[i]));
          x = this.x[i] + (x - this.x[i]) * e;
          y = this.y[i] + (y - this.y[i]) * e;
        }
        const d = f.contact(x, y, body);
        if (d < 0) continue;
        if (m === RETURN) this.freezeReturn(i);
        this.x[i] = x + f.nx * d;
        this.y[i] = y + f.ny * d;
        this.kick(i, vx * 0.9 + f.nx * push, vy * 0.9 + f.ny * push - 60 * this.n);
        f.free(i);
        this.mode[i] = FLY;
        this.callAt[i] = this.t + (0.35 + 0.45 * this.rand()) * LINGER;
        this.dur[i] = (0.5 + 0.3 * this.rand()) * EASE_HOME;
      }
    }
  }

  knockAll(strength: number) {
    const r = this.rand;
    for (let i = this.looseStart; i < this.capacity; i++) {
      if (this.mode[i] !== REST || r() > strength) continue;
      this.knock(i, (r() - 0.5) * 260, -(180 + 320 * r()) * this.n);
    }
  }

  launchLoose() {
    const r = this.rand;
    const blurb = this.ledges[1];
    for (let k = 0; k < this.looseCount; k++) {
      const i = this.looseStart + k;
      this.cut(i);
      const onBlurb = r() < 0.35 && blurb !== null;
      const tx = onBlurb ? blurb.x0 + r() * (blurb.x1 - blurb.x0) : r() * this.viewW;
      this.x[i] = tx;
      this.ang[i] = r() * TAU;
      this.flip[i] = 0;
      this.settle(i, onBlurb ? 1 : 0);
    }
  }

  burst(x: number, y: number, count: number, spread: number) {
    const r = this.rand;
    for (let k = 0; k < count; k++) {
      const i = this.looseStart + (this.nextLoose++ % this.looseCount);
      this.unpile(i);
      this.cut(i);
      const a = -Math.PI / 2 + (r() - 0.5) * spread;
      const sp = (420 + 420 * r()) * Math.sqrt(this.n);
      this.x[i] = x;
      this.y[i] = y;
      this.kick(i, Math.cos(a) * sp, Math.sin(a) * sp);
      this.field?.free(i, true);
      this.ang[i] = r() * TAU;
      this.flip[i] = r() * TAU;
      this.lift[i] = 1;
      this.mode[i] = FALL;
      this.t0[i] = this.t + 2.6 + 0.8 * r();
    }
  }

  private cut(i: number) {
    const r = this.rand;
    const sz = 6 + 7 * r();
    const corners = r() < 0.55 ? 3 : 4;
    const base = r() * TAU;
    const pts: number[] = [];
    for (let c = 0; c < 4; c++) {
      const cc = Math.min(c, corners - 1);
      const a = base + (cc * TAU) / corners + (r() - 0.5) * 0.7;
      const rad = sz * (0.7 + 0.45 * r());
      pts.push(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    if (corners === 3) {
      pts[6] = pts[4];
      pts[7] = pts[5];
    }
    const col = PALETTE[Math.floor(r() * PALETTE.length)];
    this.writeStatic(i, pts, 0, col[0], col[1], col[2]);
    this.size[i] = sz;
    this.scale[i] = 1;
  }

  private freezeReturn(i: number) {
    const p = Math.min(1, Math.max(0, (this.t - this.t0[i]) / this.dur[i]));
    const e = smooth(p);
    const hx = this.homeX(i);
    const hy = this.homeY(i);
    this.x[i] += (hx - this.x[i]) * e;
    this.y[i] += (hy - this.y[i]) * e;
    this.ang[i] *= 1 - backOut(p);
    this.flip[i] *= 1 - e;
  }

  private kick(i: number, vx: number, vy: number) {
    const r = this.rand;
    this.field?.wake(i);
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.va[i] = (r() - 0.5) * 12;
    this.vf[i] = (r() < 0.5 ? -1 : 1) * (6 + 8 * r());
  }

  private knock(i: number, vx: number, vy: number) {
    if (this.mode[i] === REST) this.unpile(i);
    this.field?.wake(i);
    if (this.mode[i] === FALL) {
      this.vx[i] += vx;
      this.vy[i] += vy;
      return;
    }
    this.kick(i, vx, vy);
    this.mode[i] = FALL;
  }

  private unpile(i: number) {
    const l = this.ledgeOf[i];
    if (l < 0) return;
    const p = this.piles[l];
    const b = this.binOf[i];
    if (b >= 0 && b < p.length) p[b] = Math.max(0, p[b] - this.size[i] * 0.35);
    this.ledgeOf[i] = -1;
  }

  private settle(i: number, l: number) {
    const ledge = this.ledges[l]!;
    const p = this.piles[l];
    const b = Math.max(0, Math.min(p.length - 1, Math.floor((this.x[i] - ledge.x0) / BIN)));
    this.y[i] = ledge.y - p[b] - this.size[i] * 0.45;
    p[b] = Math.min(PILE_MAX, p[b] + this.size[i] * 0.35);
    this.mode[i] = REST;
    this.ledgeOf[i] = l;
    this.binOf[i] = b;
    this.flip[i] = 0;
    this.vx[i] = 0;
    this.vy[i] = 0;
    this.lift[i] = 0.4;
  }

  private rest(i: number) {
    this.mode[i] = REST;
    this.flip[i] = 0;
    this.lift[i] = 0.4;
  }

  step(dt: number): number {
    const f = this.field!;
    this.t += dt;
    const t = this.t;
    const n = this.n;
    const pull = f.pull();
    const gm = Math.hypot(pull.x, pull.y);
    const ux = gm ? pull.x / gm : 0;
    const uy = gm ? pull.y / gm : 0;
    if (this.portraitCount && f.movers.length) this.brush(f);
    if (this.heat > 0 && t >= this.holdUntil) {
      this.heat *= Math.exp(-BURST_FADE * dt);
      if (this.heat < 0.004) this.heat = 0;
    }
    let active = 0;
    let portraitActive = 0;
    const end = this.capacity;
    for (let i = 0; i < end; i++) {
      if (i >= this.portraitCount && i < this.looseStart) {
        i = this.looseStart - 1;
        continue;
      }
      let m = this.mode[i];
      if (m === IDLE || m === HOME) {
        if (f.alive[i]) f.kill(i);
        continue;
      }
      if (m === BURST) {
        if (f.alive[i]) f.kill(i);
        this.spring(i, dt);
        active++;
        portraitActive++;
        continue;
      }
      if (m === REST) {
        if (f.asleep[i]) continue;
        m = this.mode[i] = FALL;
        this.va[i] = (this.rand() - 0.5) * 12;
      }
      active++;
      if (i < this.looseStart) portraitActive++;
      if (!f.alive[i]) f.free(i, true);
      if (m === FLY && t >= this.callAt[i]) {
        m = this.mode[i] = RETURN;
        this.t0[i] = t;
        this.ang[i] = wrap(this.ang[i]);
        this.flip[i] = wrap(this.flip[i]);
      }
      if (!f.asleep[i] && this.vx[i] * ux + this.vy[i] * uy > 0) {
        const k = 1 / (1 + 5.9 * this.air[i] * dt);
        const sway = 140 * n * Math.sin(0.5 * this.flip[i] + this.seed[i]) * dt;
        this.vx[i] = this.vx[i] * k + sway * uy;
        this.vy[i] = this.vy[i] * k - sway * ux;
      }
      if (m === RETURN) {
        const damp = Math.exp(-4 * dt);
        this.va[i] *= damp;
        this.vf[i] *= damp;
        this.ang[i] += this.va[i] * dt;
        this.flip[i] += this.vf[i] * dt;
        if (t - this.t0[i] >= this.dur[i]) {
          this.mode[i] = HOME;
          f.kill(i);
          this.x[i] = this.homeX(i);
          this.y[i] = this.homeY(i);
          this.ang[i] = 0;
          this.flip[i] = 0;
          this.lift[i] = 0;
        }
        continue;
      }
      if (!f.asleep[i]) {
        this.ang[i] += this.va[i] * dt;
        this.flip[i] += this.vf[i] * dt;
      }
      this.lift[i] = Math.min(1, this.lift[i] + dt * 3);
      if (m === FADE) {
        if (t >= this.t0[i]) this.scale[i] -= dt * 1.2;
        if (this.scale[i] <= 0) {
          this.scale[i] = 0;
          this.mode[i] = IDLE;
          f.kill(i);
        }
      } else if (m === FALL && this.fleeting) {
        if (t >= this.t0[i]) {
          this.mode[i] = FADE;
          this.t0[i] = t;
        }
      } else if (m === FALL && f.asleep[i]) this.rest(i);
    }
    this.portraitActive = portraitActive;
    return active;
  }

  private spring(i: number, dt: number) {
    const h = this.heat;
    const w = this.rect.w;
    const om = (9 + 5 * this.air[i]) / EASE_HOME;
    const k = om * om * dt;
    const c = Math.exp(-2 * 0.55 * om * dt);
    const hx = this.homeX(i);
    const hy = this.homeY(i);
    this.vx[i] = (this.vx[i] + (hx + h * this.ox[i] * w - this.x[i]) * k) * c;
    this.vy[i] = (this.vy[i] + (hy + h * this.oy[i] * w - this.y[i]) * k) * c;
    this.va[i] = (this.va[i] + (h * h * this.oa[i] - this.ang[i]) * k) * c;
    this.vf[i] = (this.vf[i] + (h * h * this.of[i] - this.flip[i]) * k) * c;
    this.x[i] += this.vx[i] * dt;
    this.y[i] += this.vy[i] * dt;
    this.ang[i] += this.va[i] * dt;
    this.flip[i] += this.vf[i] * dt;
    const off = Math.hypot(this.x[i] - hx, this.y[i] - hy);
    this.lift[i] = Math.min(1, off / 24);
    if (h > 0 || off > 0.75 || Math.hypot(this.vx[i], this.vy[i]) > 20 || Math.abs(this.ang[i]) > 0.02 || Math.abs(this.flip[i]) > 0.02) return;
    this.mode[i] = HOME;
    this.x[i] = hx;
    this.y[i] = hy;
    this.ang[i] = 0;
    this.flip[i] = 0;
    this.lift[i] = 0;
  }

  writeDyn() {
    const d = this.dyn;
    const t = this.t;
    const w = this.rect.w;
    for (let i = 0; i < this.capacity; i++) {
      const o = i * DYN_STRIDE;
      const m = this.mode[i];
      const loose = i >= this.looseStart;
      if (m === IDLE || (!loose && i >= this.portraitCount) || (loose && this.hideOddLoose && i & 1)) {
        d[o + 5] = 0;
        continue;
      }
      let x = this.x[i];
      let y = this.y[i];
      let a = this.ang[i];
      let f = this.flip[i];
      let lift = this.lift[i];
      let s = this.scale[i];
      if (m === RETURN) {
        const p = Math.min(1, (t - this.t0[i]) / this.dur[i]);
        const e = smooth(p);
        x += (this.homeX(i) - x) * e;
        y += (this.homeY(i) - y) * e;
        a *= 1 - backOut(p);
        f *= 1 - e;
        lift *= 1 - e;
        s *= 1 + 0.22 * Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, (p - 0.55) / 0.45))));
      }
      d[o] = x;
      d[o + 1] = y;
      d[o + 2] = a;
      d[o + 3] = f;
      d[o + 4] = lift;
      d[o + 5] = loose ? s : s * w;
    }
  }
}
