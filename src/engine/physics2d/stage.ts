import type MatterType from "matter-js";

export type MatterModule = typeof MatterType;
export type MBody = MatterType.Body;

export const LAYERS = {
  wall: 1,
  card: 2,
  piece: 4,
  planet: 8,
  cord: 16,
  particle: 32,
  button: 64,
  moon: 128,
} as const;

export type Layer = keyof typeof LAYERS;

export const STAGE = { step: 1 / 60, maxSteps: 3, gravity: 1350 };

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
  point: { x: number; y: number };
}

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
  const frameFns = new Set<(alpha: number) => void>();
  const fields = new Set<ParticleField>();
  let gx = 0;
  let gy = STAGE.gravity;
  let accumulator = 0;
  let alpha = 0;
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
      for (const [self, other] of [
        [a, b],
        [b, a],
      ])
        for (const fn of collideFns.get(self.owner) ?? []) fn({ self, other, speed, point: { x: point.x, y: point.y } });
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
      M.Bodies.rectangle(w / 2, h + thick / 2, w + thick * 2, thick, { isStatic: true }),
      M.Bodies.rectangle(w / 2, -thick / 2 - h, w + thick * 2, thick, { isStatic: true }),
      M.Bodies.rectangle(-thick / 2, h / 2, thick, h * 4, { isStatic: true }),
      M.Bodies.rectangle(w + thick / 2, h / 2, thick, h * 4, { isStatic: true }),
    ];
    for (const wall of walls) add(wall, { owner: "stage", layer: "wall" });
  };

  const fixedStep = () => {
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
    onFrame(fn: (alpha: number) => void) {
      frameFns.add(fn);
      return () => frameFns.delete(fn);
    },
    velocity(body: MBody, x: number, y: number) {
      M.Sleeping.set(body, false);
      M.Body.setVelocity(body, { x: x / 60, y: y / 60 });
    },
    speed(body: MBody) {
      return { x: body.velocity.x * 60, y: body.velocity.y * 60 };
    },
    particles(capacity: number, o: { radius: number; restitution?: number; gravityScale?: number; collides?: Layer[]; mass?: number }) {
      const f = new ParticleField(M, capacity, o, () => [...handles.values()], () => ({ x: gx, y: gy }));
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
      for (const fn of frameFns) fn(alpha);
      return n;
    },
    get awake() {
      return [...handles.values()].some((h) => !h.body.isStatic && !h.body.isSleeping) || [...fields].some((f) => f.active > 0);
    },
    clear() {
      M.Events.off(engine, "beforeUpdate", undefined as never);
      M.Events.off(engine, "collisionStart", undefined as never);
      M.Composite.clear(engine.world, false);
      M.Engine.clear(engine);
      handles.clear();
      collideFns.clear();
      frameFns.clear();
      fields.clear();
    },
  };
}

export type Stage = ReturnType<typeof createStage>;

export class ParticleField {
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly vx: Float32Array;
  readonly vy: Float32Array;
  readonly alive: Uint8Array;
  readonly radius: number;
  readonly restitution: number;
  readonly gravityScale: number;
  readonly mask: number;
  readonly mass: number;
  hits = 0;

  constructor(
    private M: MatterModule,
    readonly capacity: number,
    o: { radius: number; restitution?: number; gravityScale?: number; collides?: Layer[]; mass?: number },
    private bodies: () => Handle[],
    private gravity: () => { x: number; y: number },
  ) {
    this.x = new Float32Array(capacity);
    this.y = new Float32Array(capacity);
    this.vx = new Float32Array(capacity);
    this.vy = new Float32Array(capacity);
    this.alive = new Uint8Array(capacity);
    this.radius = o.radius;
    this.restitution = o.restitution ?? 0.3;
    this.gravityScale = o.gravityScale ?? 1;
    this.mask = mask(o.collides);
    this.mass = o.mass ?? 0.02;
  }

  get active() {
    let n = 0;
    for (let i = 0; i < this.capacity; i++) n += this.alive[i];
    return n;
  }

  spawn(i: number, x: number, y: number, vx = 0, vy = 0) {
    this.x[i] = x;
    this.y[i] = y;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.alive[i] = 1;
  }

  kill(i: number) {
    this.alive[i] = 0;
  }

  step(dt: number) {
    const g = this.gravity();
    const solids = this.bodies().filter((h) => h.body.collisionFilter.category & this.mask && h.layer !== "particle");
    const r = this.radius;
    for (let i = 0; i < this.capacity; i++) {
      if (!this.alive[i]) continue;
      this.vx[i] += g.x * this.gravityScale * dt;
      this.vy[i] += g.y * this.gravityScale * dt;
      const n = Math.min(8, Math.ceil((Math.hypot(this.vx[i], this.vy[i]) * dt) / r) || 1);
      for (let k = 0; k < n; k++) {
        this.x[i] += (this.vx[i] * dt) / n;
        this.y[i] += (this.vy[i] * dt) / n;
        for (const h of solids) this.collide(i, h.body, r, dt);
      }
    }
  }

  private collide(i: number, root: MBody, r: number, dt: number) {
    const px = this.x[i];
    const py = this.y[i];
    const b = root.bounds;
    if (px < b.min.x - r || px > b.max.x + r || py < b.min.y - r || py > b.max.y + r) return;
    const parts = root.parts.length > 1 ? root.parts.slice(1) : root.parts;
    for (const part of parts) {
      const v = part.vertices;
      let best = Infinity;
      let nx = 0;
      let ny = 0;
      let inside = true;
      for (let k = 0; k < v.length; k++) {
        const a = v[k];
        const c = v[(k + 1) % v.length];
        const ex = c.x - a.x;
        const ey = c.y - a.y;
        const len = Math.hypot(ex, ey) || 1;
        const ox = ey / len;
        const oy = -ex / len;
        const d = (px - a.x) * ox + (py - a.y) * oy;
        if (d > r) {
          inside = false;
          break;
        }
        if (r - d < best) {
          best = r - d;
          nx = ox;
          ny = oy;
        }
      }
      if (!inside) continue;
      this.x[i] += nx * best;
      this.y[i] += ny * best;
      const pv = root.velocity;
      const rvx = this.vx[i] - pv.x * 60;
      const rvy = this.vy[i] - pv.y * 60;
      const vn = rvx * nx + rvy * ny;
      if (vn >= 0) return;
      const j = -(1 + this.restitution) * vn;
      this.vx[i] += j * nx;
      this.vy[i] += j * ny;
      this.hits++;
      if (!root.isStatic) {
        this.M.Sleeping.set(root, false);
        const f = (this.mass * j) / dt / 1e6;
        this.M.Body.applyForce(root, { x: px, y: py }, { x: -nx * f, y: -ny * f });
      }
      return;
    }
  }
}
