import type MatterType from "matter-js";

export type MatterModule = typeof MatterType;
export type MBody = MatterType.Body;

import { LAYERS, STAGE, type Layer } from "./layers";

export { LAYERS, STAGE, type Layer };

export interface AddOptions {
  owner: string;
  layer: Layer;
  collides?: Layer[];
  gravityScale?: number;
}

export interface Handle {
  body: MBody;
  owner: string;
  layer: Layer;
  gravityScale: number;
}

export interface ElementOptions extends AddOptions {
  shape?: "rect" | "circle";
  static?: boolean;
  padding?: number;
  chamfer?: number;
  body?: MatterType.IBodyDefinition;
}

export interface ElementBody {
  el: HTMLElement;
  handle: Handle;
  readonly body: MBody;
  origin: { x: number; y: number };
  measure(): void;
  write(): void;
  remove(): void;
}

export interface Collide {
  self: Handle;
  other: Handle;
  speed: number;
  normal: { x: number; y: number };
  point: { x: number; y: number };
}

export interface FieldOptions {
  radius: number;
  restitution?: number;
  friction?: number;
  gravityScale?: number;
  collides?: Layer[];
  mass?: number;
}

const WALL = { isStatic: true, friction: 0.7, restitution: 0.1 };

export const mask = (collides?: Layer[]) => (collides ? collides.reduce((m, l) => m | LAYERS[l], 0) : 0xffffffff);

export function readRect(el: HTMLElement) {
  const saved = el.style.transform;
  el.style.transform = "none";
  const r = el.getBoundingClientRect();
  el.style.transform = saved;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
}

export function createStage(M: MatterModule) {
  const engine = M.Engine.create({ enableSleeping: true, positionIterations: 8, velocityIterations: 6 });
  engine.gravity.scale = 0.001;
  const handles = new Map<number, Handle>();
  const collideFns = new Map<string, Set<(c: Collide) => void>>();
  const frameFns = new Set<(alpha: number, dt: number) => boolean | void>();
  const stepFns = new Set<(dt: number) => void>();
  const fields = new Set<ParticleField>();
  let gx = 0;
  let gy = STAGE.gravity;
  let accumulator = 0;
  let alpha = 0;
  let busy = false;
  let walls: MBody[] = [];

  const setGravity = (x: number, y: number) => {
    gx = x;
    gy = y;
    engine.gravity.x = x / 1000;
    engine.gravity.y = y / 1000;
  };
  setGravity(0, STAGE.gravity);

  M.Events.on(engine, "beforeUpdate", () => {
    for (const h of handles.values()) {
      if (h.gravityScale === 1 || h.body.isStatic || h.body.isSleeping) continue;
      const k = h.body.mass * engine.gravity.scale * (h.gravityScale - 1);
      h.body.force.x += k * engine.gravity.x;
      h.body.force.y += k * engine.gravity.y;
    }
  });

  M.Events.on(engine, "collisionStart", (e) => {
    for (const pair of e.pairs) {
      const a = handles.get(pair.bodyA.parent.id);
      const b = handles.get(pair.bodyB.parent.id);
      if (!a || !b) continue;
      const rel = M.Vector.sub(pair.bodyA.parent.velocity, pair.bodyB.parent.velocity);
      const speed = M.Vector.magnitude(rel) * 60;
      const point = pair.collision.supports[0] ?? pair.bodyA.position;
      const n = pair.collision.normal;
      for (const [self, other, sign] of [
        [a, b, 1],
        [b, a, -1],
      ] as const)
        for (const fn of collideFns.get(self.owner) ?? [])
          fn({ self, other, speed, normal: { x: n.x * sign, y: n.y * sign }, point: { x: point.x, y: point.y } });
    }
  });

  const add = (body: MBody, o: AddOptions): Handle => {
    body.collisionFilter.category = LAYERS[o.layer];
    body.collisionFilter.mask = mask(o.collides);
    body.collisionFilter.group = 0;
    const h: Handle = { body, owner: o.owner, layer: o.layer, gravityScale: o.gravityScale ?? 1 };
    handles.set(body.id, h);
    M.Composite.add(engine.world, body);
    return h;
  };

  const remove = (h: Handle) => {
    if (!handles.delete(h.body.id)) return;
    M.Composite.remove(engine.world, h.body);
    for (const other of handles.values()) if (other.body.isSleeping) M.Sleeping.set(other.body, false);
  };

  const element = (el: HTMLElement, o: ElementOptions): ElementBody => {
    const r = readRect(el);
    const pad = o.padding ?? 0;
    const opts: MatterType.IBodyDefinition = { isStatic: !!o.static, ...o.body };
    const body =
      o.shape === "circle"
        ? M.Bodies.circle(r.x, r.y, Math.max(r.w, r.h) / 2 + pad, opts)
        : M.Bodies.rectangle(r.x, r.y, r.w + pad * 2, r.h + pad * 2, { ...opts, chamfer: o.chamfer ? { radius: o.chamfer } : undefined });
    const handle = add(body, o);
    let size = { w: r.w, h: r.h };
    const eb: ElementBody = {
      el,
      handle,
      body,
      origin: { x: r.x, y: r.y },
      measure() {
        const m = readRect(el);
        eb.origin = { x: m.x, y: m.y };
        if (!body.isStatic) return;
        if (m.w > 0 && m.h > 0 && size.w > 0 && size.h > 0) M.Body.scale(body, m.w / size.w, m.h / size.h);
        size = { w: m.w, h: m.h };
        M.Body.setPosition(body, { x: m.x, y: m.y });
      },
      write() {
        const dx = body.position.x - eb.origin.x;
        const dy = body.position.y - eb.origin.y;
        el.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) rotate(${body.angle.toFixed(4)}rad)`;
      },
      remove() {
        remove(handle);
        el.style.transform = "";
      },
    };
    return eb;
  };

  const bounds = (w: number, h: number, thick = 400) => {
    for (const wall of walls) remove(handles.get(wall.id)!);
    walls = [
      M.Bodies.rectangle(w / 2, h + thick / 2, w + thick * 2, thick, WALL),
      M.Bodies.rectangle(w / 2, -thick / 2 - h, w + thick * 2, thick, WALL),
      M.Bodies.rectangle(-thick / 2, h / 2, thick, h * 4, WALL),
      M.Bodies.rectangle(w + thick / 2, h / 2, thick, h * 4, WALL),
    ];
    for (const wall of walls) add(wall, { owner: "stage", layer: "wall" });
  };

  const fixedStep = () => {
    for (const fn of stepFns) fn(STAGE.step);
    M.Engine.update(engine, STAGE.step * 1000);
    for (const f of fields) f.step(STAGE.step);
  };

  return {
    matter: M,
    engine,
    add,
    remove,
    element,
    bounds,
    setGravity,
    get gravity() {
      return { x: gx, y: gy };
    },
    get alpha() {
      return alpha;
    },
    get busy() {
      return busy;
    },
    handles() {
      return [...handles.values()];
    },
    owned(owner: string) {
      return [...handles.values()].filter((h) => h.owner === owner);
    },
    removeOwner(owner: string) {
      for (const h of [...handles.values()]) if (h.owner === owner) remove(h);
      collideFns.delete(owner);
    },
    onCollide(owner: string, fn: (c: Collide) => void) {
      const set = collideFns.get(owner) ?? new Set();
      set.add(fn);
      collideFns.set(owner, set);
      return () => set.delete(fn);
    },
    onFrame(fn: (alpha: number, dt: number) => boolean | void) {
      frameFns.add(fn);
      return () => frameFns.delete(fn);
    },
    onStep(fn: (dt: number) => void) {
      stepFns.add(fn);
      return () => stepFns.delete(fn);
    },
    velocity(body: MBody, x: number, y: number) {
      M.Sleeping.set(body, false);
      M.Body.setVelocity(body, { x: x / 60, y: y / 60 });
    },
    speed(body: MBody) {
      return { x: body.velocity.x * 60, y: body.velocity.y * 60 };
    },
    particles(capacity: number, o: FieldOptions) {
      const f = new ParticleField(M, capacity, o, () => [...handles.values()], () => ({ x: gx, y: gy }), () => [...fields].filter((p) => p !== f));
      fields.add(f);
      return {
        field: f,
        remove: () => fields.delete(f),
      };
    },
    step(dt: number) {
      accumulator += Math.min(dt, STAGE.step * STAGE.maxSteps);
      let n = 0;
      while (accumulator >= STAGE.step && n < STAGE.maxSteps) {
        fixedStep();
        accumulator -= STAGE.step;
        n++;
      }
      alpha = accumulator / STAGE.step;
      busy = false;
      for (const fn of frameFns) busy = fn(alpha, dt) === true || busy;
      return n;
    },
    get awake() {
      return [...handles.values()].some((h) => !h.body.isStatic && !h.body.isSleeping) || [...fields].some((f) => f.moving > 0);
    },
    clear() {
      M.Events.off(engine, "beforeUpdate", undefined as never);
      M.Events.off(engine, "collisionStart", undefined as never);
      M.Composite.clear(engine.world, false);
      M.Engine.clear(engine);
      handles.clear();
      collideFns.clear();
      frameFns.clear();
      stepFns.clear();
      fields.clear();
    },
  };
}

export type Stage = ReturnType<typeof createStage>;

const CELL = 96;
const cellKey = (cx: number, cy: number) => (cx + 4096) * 8192 + cy + 4096;
const SLEEP_SPEED = 20;
const SLEEP_PULL = 100;
const SLEEP_STEPS = 10;
const MOVER_JUMP = 60;

interface Pose {
  x: number;
  y: number;
  a: number;
  min: { x: number; y: number };
  max: { x: number; y: number };
}

export interface Mover {
  body: MBody;
  vx: number;
  vy: number;
}

export class ParticleField {
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly vx: Float32Array;
  readonly vy: Float32Array;
  readonly alive: Uint8Array;
  readonly ghost: Uint8Array;
  readonly asleep: Uint8Array;
  readonly radius: number;
  readonly restitution: number;
  readonly friction: number;
  readonly mask: number;
  readonly mass: number;
  gravityScale: number;
  hits = 0;
  live = 0;
  nx = 0;
  ny = 0;
  movers: Mover[] = [];
  private still: Uint8Array;
  private solids = new Map<number, Handle[]>();
  private beds = new Map<number, number[]>();
  private poses = new Map<number, Pose>();
  private woke: number[] = [];
  private gx = 0;
  private gy = 0;
  private gm = 0;

  constructor(
    private M: MatterModule,
    readonly capacity: number,
    o: FieldOptions,
    private bodies: () => Handle[],
    private gravity: () => { x: number; y: number },
    readonly peers: () => ParticleField[] = () => [],
  ) {
    this.x = new Float32Array(capacity);
    this.y = new Float32Array(capacity);
    this.vx = new Float32Array(capacity);
    this.vy = new Float32Array(capacity);
    this.alive = new Uint8Array(capacity);
    this.ghost = new Uint8Array(capacity);
    this.asleep = new Uint8Array(capacity);
    this.still = new Uint8Array(capacity);
    this.radius = o.radius;
    this.restitution = o.restitution ?? 0.3;
    this.friction = o.friction ?? 0.15;
    this.gravityScale = o.gravityScale ?? 1;
    this.mask = mask(o.collides);
    this.mass = o.mass ?? 0.02;
  }

  get active() {
    let n = 0;
    for (let i = 0; i < this.capacity; i++) n += this.alive[i];
    return n;
  }

  get moving() {
    let n = 0;
    for (let i = 0; i < this.capacity; i++) n += this.alive[i] & (this.asleep[i] ^ 1);
    return n;
  }

  pull() {
    const g = this.gravity();
    return { x: g.x * this.gravityScale, y: g.y * this.gravityScale };
  }

  spawn(i: number, x: number, y: number, vx = 0, vy = 0, ghost = false) {
    this.x[i] = x;
    this.y[i] = y;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.free(i, ghost);
  }

  free(i: number, ghost = false) {
    this.live += this.alive[i] ^ 1;
    this.alive[i] = 1;
    this.ghost[i] = ghost ? 1 : 0;
    this.wake(i);
  }

  kill(i: number) {
    if (this.asleep[i]) this.woke.push(i);
    this.live -= this.alive[i];
    this.alive[i] = 0;
    this.asleep[i] = 0;
  }

  wake(i: number) {
    if (this.asleep[i]) this.woke.push(i);
    this.asleep[i] = 0;
    this.still[i] = 0;
  }

  step(dt: number) {
    if (!this.live) {
      this.beds.clear();
      this.woke.length = 0;
      this.index(dt, false);
      return;
    }
    const g = this.gravity();
    const gx = g.x * this.gravityScale;
    const gy = g.y * this.gravityScale;
    const gm = Math.hypot(gx, gy);
    const ux = gm ? gx / gm : 0;
    const uy = gm ? gy / gm : 0;
    if (Math.hypot(ux - this.gx, uy - this.gy) > 0.05 || Math.abs(gm - this.gm) > 0.25 * Math.max(this.gm, 1)) {
      for (let i = 0; i < this.capacity; i++) this.wake(i);
      this.gx = ux;
      this.gy = uy;
      this.gm = gm;
    }
    this.index(dt);
    this.cascade();
    const r = this.radius;
    for (let i = 0; i < this.capacity; i++) {
      if (!this.alive[i] || this.asleep[i]) continue;
      this.vx[i] += gx * dt;
      this.vy[i] += gy * dt;
      const n = Math.min(8, Math.ceil((Math.hypot(this.vx[i], this.vy[i]) * dt) / r) || 1);
      for (let k = 0; k < n; k++) {
        this.x[i] += (this.vx[i] * dt) / n;
        this.y[i] += (this.vy[i] * dt) / n;
        const near = this.solids.get(cellKey(Math.floor(this.x[i] / CELL), Math.floor(this.y[i] / CELL)));
        if (this.ghost[i]) {
          if ((this.vx[i] * ux + this.vy[i] * uy > 0 || !gm) && !near?.some((h) => h.layer !== "wall" && this.inside(i, h.body))) this.ghost[i] = 0;
          continue;
        }
        if (near) for (const h of near) this.collide(i, h.body, r, dt);
        if (this.beds.size) this.lie(i);
      }
      if (gm > SLEEP_PULL && Math.hypot(this.vx[i], this.vy[i]) < SLEEP_SPEED) this.still[i]++;
      else this.still[i] = 0;
      if (this.still[i] >= SLEEP_STEPS) this.sleep(i);
    }
  }

  private sleep(i: number) {
    this.asleep[i] = 1;
    this.vx[i] = 0;
    this.vy[i] = 0;
    const d = this.radius * 2;
    const key = cellKey(Math.floor(this.x[i] / d), Math.floor(this.y[i] / d));
    const bed = this.beds.get(key);
    if (bed) bed.push(i);
    else this.beds.set(key, [i]);
  }

  private index(dt: number, cells = true) {
    const r = this.radius;
    this.solids.clear();
    this.movers = [];
    const seen = new Set<number>();
    for (const h of this.bodies()) {
      const b = h.body;
      if (!(b.collisionFilter.category & this.mask) || !(b.collisionFilter.mask & LAYERS.particle) || h.layer === "particle") continue;
      seen.add(b.id);
      const { min, max } = b.bounds;
      if (cells)
        for (let cx = Math.floor((min.x - r) / CELL); cx <= Math.floor((max.x + r) / CELL); cx++)
        for (let cy = Math.floor((min.y - r) / CELL); cy <= Math.floor((max.y + r) / CELL); cy++) {
          const key = cellKey(cx, cy);
          const list = this.solids.get(key);
          if (list) list.push(h);
          else this.solids.set(key, [h]);
        }
      const last = this.poses.get(b.id);
      const pose = { x: b.position.x, y: b.position.y, a: b.angle, min: { ...min }, max: { ...max } };
      const shift = last ? Math.hypot(pose.x - last.x, pose.y - last.y) : 0;
      if (shift > 0 && shift < MOVER_JUMP) this.movers.push({ body: b, vx: (pose.x - last!.x) / dt, vy: (pose.y - last!.y) / dt });
      if (!b.isStatic && !b.isSleeping) this.rouse(min, max);
      else if (last && (Math.abs(last.x - pose.x) > 0.05 || Math.abs(last.y - pose.y) > 0.05 || Math.abs(last.a - pose.a) > 1e-4)) {
        this.rouse(last.min, last.max);
        this.rouse(min, max);
      }
      this.poses.set(b.id, pose);
    }
    for (const [id, pose] of this.poses)
      if (!seen.has(id)) {
        this.rouse(pose.min, pose.max);
        this.poses.delete(id);
      }
  }

  private rouse(min: { x: number; y: number }, max: { x: number; y: number }) {
    if (!this.beds.size) return;
    const d = this.radius * 2;
    const pad = d * 1.5;
    for (let cx = Math.floor((min.x - pad) / d); cx <= Math.floor((max.x + pad) / d); cx++)
      for (let cy = Math.floor((min.y - pad) / d); cy <= Math.floor((max.y + pad) / d); cy++)
        for (const j of this.beds.get(cellKey(cx, cy)) ?? []) this.wake(j);
  }

  private cascade() {
    const d = this.radius * 2;
    this.beds.clear();
    for (let i = 0; i < this.capacity; i++) {
      if (!this.alive[i] || !this.asleep[i]) continue;
      const key = cellKey(Math.floor(this.x[i] / d), Math.floor(this.y[i] / d));
      const bed = this.beds.get(key);
      if (bed) bed.push(i);
      else this.beds.set(key, [i]);
    }
    const reach = d * 1.25;
    while (this.woke.length) {
      const i = this.woke.pop()!;
      const cx = Math.floor(this.x[i] / d);
      const cy = Math.floor(this.y[i] / d);
      for (let ox = -1; ox <= 1; ox++)
        for (let oy = -1; oy <= 1; oy++)
          for (const j of this.beds.get(cellKey(cx + ox, cy + oy)) ?? [])
            if (this.asleep[j] && Math.hypot(this.x[j] - this.x[i], this.y[j] - this.y[i]) < reach) this.wake(j);
    }
    for (const [key, bed] of this.beds) {
      const kept = bed.filter((j) => this.asleep[j]);
      if (kept.length) this.beds.set(key, kept);
      else this.beds.delete(key);
    }
  }

  private lie(i: number) {
    const d = this.radius * 2;
    const cx = Math.floor(this.x[i] / d);
    const cy = Math.floor(this.y[i] / d);
    for (let ox = -1; ox <= 1; ox++)
      for (let oy = -1; oy <= 1; oy++)
        for (const j of this.beds.get(cellKey(cx + ox, cy + oy)) ?? []) {
          const dx = this.x[i] - this.x[j];
          const dy = this.y[i] - this.y[j];
          const dist = Math.hypot(dx, dy);
          if (dist >= d || dist === 0) continue;
          const nx = dx / dist;
          const ny = dy / dist;
          this.x[i] += nx * (d - dist);
          this.y[i] += ny * (d - dist);
          this.bounce(i, nx, ny, this.vx[i], this.vy[i]);
        }
  }

  private bounce(i: number, nx: number, ny: number, rvx: number, rvy: number) {
    const vn = rvx * nx + rvy * ny;
    if (vn >= 0) return 0;
    const j = -(1 + this.restitution) * vn;
    const tx = rvx - vn * nx;
    const ty = rvy - vn * ny;
    this.vx[i] += j * nx - tx * this.friction;
    this.vy[i] += j * ny - ty * this.friction;
    return j;
  }

  private depth(px: number, py: number, part: MBody, r: number) {
    const v = part.vertices;
    let best = Infinity;
    for (let k = 0; k < v.length; k++) {
      const a = v[k];
      const c = v[(k + 1) % v.length];
      const ex = c.x - a.x;
      const ey = c.y - a.y;
      const len = Math.hypot(ex, ey) || 1;
      const ox = ey / len;
      const oy = -ex / len;
      const d = (px - a.x) * ox + (py - a.y) * oy;
      if (d > r) return -1;
      if (r - d < best) {
        best = r - d;
        this.nx = ox;
        this.ny = oy;
      }
    }
    return best;
  }

  contact(px: number, py: number, root: MBody) {
    const r = this.radius;
    const b = root.bounds;
    if (px < b.min.x - r || px > b.max.x + r || py < b.min.y - r || py > b.max.y + r) return -1;
    const parts = root.parts.length > 1 ? root.parts.slice(1) : root.parts;
    for (const part of parts) {
      const d = this.depth(px, py, part, r);
      if (d >= 0) return d;
    }
    return -1;
  }

  private inside(i: number, root: MBody) {
    const parts = root.parts.length > 1 ? root.parts.slice(1) : root.parts;
    return parts.some((part) => this.depth(this.x[i], this.y[i], part, this.radius) >= 0);
  }

  private collide(i: number, root: MBody, r: number, dt: number) {
    const px = this.x[i];
    const py = this.y[i];
    const b = root.bounds;
    if (px < b.min.x - r || px > b.max.x + r || py < b.min.y - r || py > b.max.y + r) return false;
    const parts = root.parts.length > 1 ? root.parts.slice(1) : root.parts;
    for (const part of parts) {
      const best = this.depth(px, py, part, r);
      if (best < 0) continue;
      const nx = this.nx;
      const ny = this.ny;
      this.x[i] += nx * best;
      this.y[i] += ny * best;
      const pv = root.velocity;
      const j = this.bounce(i, nx, ny, this.vx[i] - pv.x * 60, this.vy[i] - pv.y * 60);
      if (!j) return true;
      this.hits++;
      if (!root.isStatic) {
        this.M.Sleeping.set(root, false);
        const f = (this.mass * j) / dt / 1e6;
        this.M.Body.applyForce(root, { x: px, y: py }, { x: -nx * f, y: -ny * f });
      }
      return true;
    }
    return false;
  }
}
