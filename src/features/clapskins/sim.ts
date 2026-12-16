import type { ParticleField } from "../../engine/physics2d/stage";
import type { PlantPerch } from "../plant/perches";
import type { EffectDef } from "./effects";
import { RAMP_IDS, type ShapeId } from "./shapes";

const IMPLODE_S = 0.42;

export type Perch = PlantPerch;

export interface Group {
  shape: ShapeId;
  offset: number;
  count: number;
}

export const STRIDE = 8;
export const IDLE = 0;
export const FLY = 1;
export const REST = 2;
export const POP = 3;
export const FADE = 4;
const FADE_S = 0.45;
const POP_S = 0.16;
const LEAST = 3;
const WIND = 170;
const TAU = Math.PI * 2;

const backOut = (s: number) => {
  const u = s - 1;
  return 1 + 2.4 * u * u * u + 1.4 * u * u;
};

export class SkinSim {
  readonly cap: number;
  readonly mode: Uint8Array;
  readonly shape: Uint8Array;
  readonly ramp: Uint8Array;
  readonly age: Float32Array;
  readonly life: Float32Array;
  readonly ang: Float32Array;
  readonly va: Float32Array;
  readonly flip: Float32Array;
  readonly vf: Float32Array;
  readonly size: Float32Array;
  readonly seed: Float32Array;
  readonly px: Float32Array;
  readonly py: Float32Array;
  readonly perch: Int32Array;
  readonly u: Float32Array;
  readonly fade: Float32Array;
  readonly born: Float64Array;
  readonly out: Float32Array;
  groups: Group[] = [];
  live = 0;
  perched = 0;
  viewW = 0;
  viewH = 0;
  private x: Float32Array;
  private y: Float32Array;
  private vx: Float32Array;
  private vy: Float32Array;
  private t = 0;
  private cursor = 0;
  private ramps: number[];
  readonly shapes: ShapeId[];

  constructor(
    readonly def: EffectDef,
    readonly field: ParticleField,
    private rand: () => number = Math.random,
  ) {
    const c = (this.cap = field.capacity);
    this.x = field.x;
    this.y = field.y;
    this.vx = field.vx;
    this.vy = field.vy;
    field.gravityScale = def.gravity;
    this.mode = new Uint8Array(c);
    this.shape = new Uint8Array(c);
    this.ramp = new Uint8Array(c);
    this.age = new Float32Array(c);
    this.life = new Float32Array(c);
    this.ang = new Float32Array(c);
    this.va = new Float32Array(c);
    this.flip = new Float32Array(c);
    this.vf = new Float32Array(c);
    this.size = new Float32Array(c);
    this.seed = new Float32Array(c);
    this.px = new Float32Array(c);
    this.py = new Float32Array(c);
    this.perch = new Int32Array(c).fill(-1);
    this.u = new Float32Array(c);
    this.fade = new Float32Array(c);
    this.born = new Float64Array(c);
    this.out = new Float32Array(c * STRIDE);
    this.ramps = def.ramps.map((r) => RAMP_IDS.indexOf(r));
    this.shapes = def.pop ? [...def.shapes, "pop"] : def.shapes;
  }

  setView(w: number, h: number) {
    this.viewW = w;
    this.viewH = h;
  }

  private slot() {
    for (let k = 0; k < this.cap; k++) {
      const i = (this.cursor + k) % this.cap;
      if (this.mode[i] === IDLE || this.mode[i] === FADE) {
        this.cursor = i + 1;
        return i;
      }
    }
    return -1;
  }

  private oldest() {
    let best = 0;
    for (let i = 1; i < this.cap; i++) if (this.born[i] < this.born[best]) best = i;
    return best;
  }

  private aim(k: number, n: number) {
    const d = this.def;
    const r = this.rand;
    const wobble = (r() - 0.5) * d.spread;
    switch (d.emit) {
      case "ring":
      case "implode":
        return (k / n) * TAU + wobble * 0.15;
      case "sides":
        return (k % 2 ? -0.45 : -Math.PI + 0.45) + wobble;
      case "spill":
      case "rain":
        return Math.PI / 2 + wobble;
      default:
        return -Math.PI / 2 + wobble;
    }
  }

  burst(x: number, y: number, amount = 1) {
    const d = this.def;
    const r = this.rand;
    const n = Math.max(1, Math.round(d.count * amount));
    for (let k = 0; k < n; k++) {
      let i = this.slot();
      if (i < 0 && k < LEAST) i = this.oldest();
      if (i < 0) return;
      const a = this.aim(k, n);
      let sp = (d.speed[0] + (d.speed[1] - d.speed[0]) * r()) * Math.sqrt(amount);
      let sx = x + (r() - 0.5) * 8;
      let sy = y + (r() - 0.5) * 6;
      if (d.emit === "rain") {
        sx = x + (r() - 0.5) * 360;
        sy = y - 140 - r() * 160;
      } else if (d.emit === "implode") {
        const reach = sp * IMPLODE_S;
        sx = x + Math.cos(a) * reach;
        sy = y + Math.sin(a) * reach;
      }
      const dir = d.emit === "implode" ? a + Math.PI : a;
      if (d.emit === "jet") sp *= 0.55 + (0.45 * (k + 1)) / n;
      this.field.spawn(i, sx, sy, Math.cos(dir) * sp, Math.sin(dir) * sp, true);
      this.mode[i] = FLY;
      this.perch[i] = -1;
      this.age[i] = 0;
      this.fade[i] = 0;
      this.born[i] = this.t + k * 1e-6;
      this.life[i] = d.emit === "implode" ? IMPLODE_S * (0.9 + 0.2 * r()) : d.life[0] + (d.life[1] - d.life[0]) * r();
      this.size[i] = (d.size[0] + (d.size[1] - d.size[0]) * r()) * (0.75 + 0.25 * Math.sqrt(amount));
      this.seed[i] = r() * TAU;
      this.ang[i] = d.face === "travel" ? dir : d.face === "upright" ? 0 : r() * TAU;
      this.va[i] = (r() - 0.5) * 2 * d.spin;
      this.flip[i] = d.tumble ? r() * TAU : 0;
      this.vf[i] = (r() < 0.5 ? -1 : 1) * d.tumble * (0.6 + 0.4 * r());
      this.shape[i] = Math.floor(r() * d.shapes.length);
      this.ramp[i] = this.ramps[Math.floor(r() * this.ramps.length)];
      this.px[i] = this.x[i];
      this.py[i] = this.y[i];
    }
  }

  step(dt: number, perches: readonly Perch[] = []) {
    const d = this.def;
    const f = this.field;
    this.t += dt;
    const drag = 1 / (1 + d.drag * dt);
    let byKey: Map<number, Perch> | null = null;
    let plantX = 0;
    if (d.perch && perches.length) {
      for (const p of perches) plantX += (p.x0 + p.x1) / 2;
      plantX /= perches.length;
    }
    let live = 0;
    let perched = 0;
    for (let i = 0; i < this.cap; i++) {
      const m = this.mode[i];
      if (m === IDLE) continue;
      live++;
      this.age[i] += dt;
      const age = this.age[i];
      if (m === FADE || m === POP) {
        this.fade[i] += dt;
        if (this.fade[i] >= (m === POP ? POP_S : FADE_S)) this.retire(i);
        else this.turn(i, dt);
        continue;
      }
      if (m === REST) {
        if (this.perch[i] >= 0) {
          byKey ??= new Map(perches.map((p) => [p.key, p]));
          const p = byKey.get(this.perch[i]);
          if (!p) {
            this.perch[i] = -1;
            this.mode[i] = FLY;
            f.spawn(i, this.x[i], this.y[i], 0, 0, false);
          } else {
            perched++;
            this.x[i] = p.x0 + (p.x1 - p.x0) * this.u[i];
            this.y[i] = p.y0 + (p.y1 - p.y0) * this.u[i] - this.size[i] * 0.3;
          }
        } else if (!f.asleep[i] && f.alive[i]) this.mode[i] = FLY;
        if (age >= this.life[i]) this.end(i);
        continue;
      }
      const wind = d.perch && perches.length && age > 0.3 ? Math.sign(plantX - this.x[i]) * Math.min(WIND, Math.abs(plantX - this.x[i]) * 0.8) : 0;
      if (f.alive[i] && !f.asleep[i]) {
        this.vx[i] = wind + (this.vx[i] - wind) * drag;
        this.vy[i] *= drag;
      }
      this.turn(i, dt);
      if (d.curl) {
        const c = Math.cos(d.curl * dt);
        const s = Math.sin(d.curl * dt);
        const vx = this.vx[i];
        this.vx[i] = vx * c - this.vy[i] * s;
        this.vy[i] = vx * s + this.vy[i] * c;
      }
      if (d.sway) this.vx[i] += d.sway * Math.sin(age * 2.6 + this.seed[i]) * dt;
      if (d.face === "travel") {
        if (Math.hypot(this.vx[i], this.vy[i]) > 8) this.ang[i] = Math.atan2(this.vy[i], this.vx[i]);
      } else if (d.face === "upright") this.ang[i] = 0.32 * Math.sin(age * 3.2 + this.seed[i]);
      if (d.perch && wind && this.vy[i] > 0 && this.land(i, perches)) {
        perched++;
        continue;
      }
      if (f.asleep[i] && d.face !== "travel") {
        this.mode[i] = REST;
        this.life[i] = Math.max(age + (d.perch ? 2.5 : 0.8), Math.min(this.life[i], age + 2.5));
      }
      const y = this.y[i];
      const x = this.x[i];
      if (y > this.viewH + 80 || y < -this.viewH || x < -120 || x > this.viewW + 120) this.retire(i);
      else if (age >= this.life[i]) this.end(i);
      this.px[i] = x;
      this.py[i] = y;
    }
    this.live = live;
    this.perched = perched;
    return live;
  }

  private turn(i: number, dt: number) {
    this.ang[i] += this.va[i] * dt;
    this.flip[i] += this.vf[i] * dt;
  }

  private land(i: number, perches: readonly Perch[]) {
    const x = this.x[i];
    for (const p of perches) {
      const lo = Math.min(p.x0, p.x1);
      const hi = Math.max(p.x0, p.x1);
      if (x < lo || x > hi || hi - lo < 1) continue;
      const u = (x - p.x0) / (p.x1 - p.x0);
      const at = p.y0 + (p.y1 - p.y0) * u;
      if (this.py[i] > at + 2 || this.y[i] < at) continue;
      this.mode[i] = REST;
      this.perch[i] = p.key;
      this.u[i] = u;
      this.field.kill(i);
      this.vx[i] = 0;
      this.vy[i] = 0;
      this.va[i] = 0;
      this.vf[i] = 0;
      this.flip[i] = 0;
      this.ang[i] = Math.atan2(p.y1 - p.y0, p.x1 - p.x0) + (this.rand() - 0.5) * 0.6;
      this.life[i] = this.age[i] + 5 + 3 * this.rand();
      this.y[i] = at - this.size[i] * 0.3;
      return true;
    }
    return false;
  }

  private end(i: number) {
    if (this.def.pop) {
      this.mode[i] = POP;
      this.shape[i] = this.shapes.length - 1;
      this.field.kill(i);
    } else this.mode[i] = FADE;
    this.fade[i] = 0;
  }

  private retire(i: number) {
    this.mode[i] = IDLE;
    this.perch[i] = -1;
    this.field.kill(i);
  }

  write() {
    const d = this.def;
    const counts = this.shapes.map(() => 0);
    for (let i = 0; i < this.cap; i++) if (this.mode[i] !== IDLE) counts[this.shape[i]]++;
    const starts: number[] = [];
    let at = 0;
    this.groups = [];
    counts.forEach((c, s) => {
      starts.push(at);
      if (c) this.groups.push({ shape: this.shapes[s], offset: at, count: c });
      at += c;
    });
    const o = this.out;
    for (let i = 0; i < this.cap; i++) {
      const m = this.mode[i];
      if (m === IDLE) continue;
      const age = this.age[i];
      const seed = this.seed[i];
      const k = starts[this.shape[i]]++ * STRIDE;
      let scale = this.size[i];
      let stretch = 1;
      let flip = this.flip[i];
      let alpha = m === FADE ? 1 - this.fade[i] / FADE_S : 1;
      if (d.stretch) stretch = Math.min(3.4, Math.max(1, Math.hypot(this.vx[i], this.vy[i]) / d.stretch));
      if (d.grow) scale *= backOut(Math.min(1, age / 0.18));
      if (d.pulse) scale *= 1 + d.pulse * Math.sin(age * 14 + seed) * Math.exp(-age * 1.5);
      if (d.swell) {
        scale *= 1 + d.swell * age;
        alpha *= Math.max(0, 1 - age / this.life[i]);
      }
      if (d.blink) alpha *= 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(age * d.blink + seed));
      if (d.pop) {
        stretch = 1 + 0.1 * Math.sin(age * 13 + seed);
        if (m === POP) {
          const p = this.fade[i] / POP_S;
          scale *= 1 + 0.8 * p;
          alpha = 1 - p;
          stretch = 1;
        }
      }
      if (m === FADE && !d.keep) scale *= Math.sqrt(Math.max(0, alpha));
      if (m === REST) flip = 0;
      o[k] = this.x[i];
      o[k + 1] = this.y[i];
      o[k + 2] = this.ang[i];
      o[k + 3] = scale;
      o[k + 4] = stretch;
      o[k + 5] = flip;
      o[k + 6] = Math.max(0, alpha);
      o[k + 7] = this.ramp[i];
    }
    return at;
  }
}
