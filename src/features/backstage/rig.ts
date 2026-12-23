import type MatterType from "matter-js";
import { acquireStage, releaseStage, wakeStage } from "../../engine/physics2d/loop";
import type { Stage } from "../../engine/physics2d/stage";
import { capSpeed, gripForce, nudge } from "./grip";
import { bounds, LOOSE, type LooseDef, type LooseId } from "./looseItems";
import { apply, invert, planeToScreen } from "./plane";
import type { Plan } from "./set";
import type { Sound } from "./sound";
import type { Metrics } from "./spring";

const OWNER = "backstage";
const HITS = ["wall", "prop"] as const;

type Piece = { def: LooseDef; el: HTMLElement; body: MatterType.Body; ox: number; oy: number; w: number; h: number; shown: string; saved: { vx: number; vy: number; w: number } | null };
type Hold = { piece: Piece; lx: number; ly: number; tx: number; ty: number };

export type RigOptions = {
  plan: Plan;
  metrics: Metrics;
  els: Map<LooseId, HTMLElement>;
  sound: Sound;
  onWater: (angle: number) => void;
};

export function createRig(o: RigOptions) {
  let stage: Stage | null = null;
  let gone = false;
  let frozen = false;
  const pieces = new Map<LooseId, Piece>();
  const holds = new Map<number, Hold>();
  const offs: (() => void)[] = [];
  const toPlane = invert(planeToScreen(o.metrics, Math.PI, o.plan.z));
  let lastBump = 0;
  const slosh = { q: 0, v: 0, shown: NaN };

  const build = (s: Stage) => {
    const { Bodies, Body } = s.matter;
    const k = o.plan.k;
    const solid = (x: number, y: number, w: number, h: number) =>
      s.add(Bodies.rectangle(x + w / 2, y + h / 2, w, h, { isStatic: true, friction: 0.8, restitution: 0.1 }), { owner: OWNER, layer: "prop", collides: [...HITS] });
    for (const r of o.plan.solids) solid(r.x, r.y, r.w, r.h);
    const [left, right] = o.plan.sides;
    solid(left - 400, -o.metrics.height, 400, o.metrics.height * 3);
    solid(right, -o.metrics.height, 400, o.metrics.height * 3);

    for (const def of LOOSE) {
      const spot = o.plan.spots[def.id];
      const el = o.els.get(def.id);
      if (!spot || !el) continue;
      const shapes = def.shapes.length ? def.shapes : [{ x: 0, y: 0, w: el.offsetWidth / k, h: el.offsetHeight / k, round: 0.5 }];
      const box = bounds(shapes);
      const w = (def.w || box.w) * k;
      const h = (def.h || box.h) * k;
      const x0 = spot.x - w / 2;
      const y0 = spot.y - h - 0.5;
      const parts = shapes.map((sh) => {
        const cx = x0 + (sh.x + sh.w / 2) * k;
        const cy = y0 + (sh.y + sh.h / 2) * k;
        const density = sh.density ?? 1;
        return sh.circle
          ? Bodies.circle(cx, cy, (sh.w * k) / 2, { density })
          : Bodies.rectangle(cx, cy, sh.w * k, sh.h * k, { density, chamfer: sh.round ? { radius: sh.round * k } : undefined });
      });
      const body = parts.length === 1 ? parts[0] : Body.create({ parts });
      Body.setMass(body, def.feel.mass);
      Body.setInertia(body, (def.feel.mass * ((box.w * k) ** 2 + (box.h * k) ** 2)) / 6);
      Object.assign(body, { friction: def.feel.friction, frictionStatic: 0.9, restitution: def.feel.bounce, frictionAir: 0.015 });
      s.add(body, { owner: OWNER, layer: "prop", collides: [...HITS] });
      el.style.width = `${w}px`;
      el.style.height = `${h}px`;
      pieces.set(def.id, { def, el, body, ox: x0 - body.position.x, oy: y0 - body.position.y, w, h, shown: "", saved: null });
    }
  };

  const pose = (p: Piece, alpha: number) => {
    const b = p.body as MatterType.Body & { positionPrev: MatterType.Vector; anglePrev: number };
    const x = b.positionPrev.x + (b.position.x - b.positionPrev.x) * alpha;
    const y = b.positionPrev.y + (b.position.y - b.positionPrev.y) * alpha;
    const a = b.anglePrev + (b.angle - b.anglePrev) * alpha;
    return { x, y, a };
  };

  const draw = (alpha: number) => {
    for (const p of pieces.values()) {
      const resting = String(p.body.isSleeping);
      if (p.el.dataset.resting !== resting) p.el.dataset.resting = resting;
      const { x, y, a } = pose(p, alpha);
      const t = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${a.toFixed(4)}rad) translate(${p.ox.toFixed(2)}px, ${p.oy.toFixed(2)}px)`;
      if (t === p.shown) continue;
      p.shown = t;
      p.el.style.transform = t;
    }
  };

  const water = (dt: number) => {
    const jug = pieces.get("jug");
    if (!jug) return false;
    const a = jug.body.angle;
    const h = Math.min(dt, 0.05);
    slosh.v += (90 * (a - slosh.q) - 5 * slosh.v) * h;
    slosh.q += slosh.v * h;
    const local = -a + 0.7 * (a - slosh.q);
    if (Math.abs(local - slosh.shown) > 2e-4) {
      slosh.shown = local;
      o.onWater(local);
    }
    return Math.abs(a - slosh.q) > 0.002 || Math.abs(slosh.v) > 0.01;
  };

  const world = (p: Piece, lx: number, ly: number) => {
    const { position, angle } = p.body;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return { x: position.x + lx * c - ly * s, y: position.y + lx * s + ly * c };
  };

  const step = () => {
    if (!stage) return;
    const { Body, Sleeping } = stage.matter;
    for (const hold of holds.values()) {
      const b = hold.piece.body;
      if (frozen) {
        const at = world(hold.piece, hold.lx, hold.ly);
        Body.setPosition(b, { x: b.position.x + hold.tx - at.x, y: b.position.y + hold.ty - at.y });
        hold.piece.saved = null;
        continue;
      }
      const at = world(hold.piece, hold.lx, hold.ly);
      const rx = at.x - b.position.x;
      const ry = at.y - b.position.y;
      const w = b.angularVelocity * 60;
      const f = gripForce(b.mass, hold.tx - at.x, hold.ty - at.y, b.velocity.x * 60 - w * ry, b.velocity.y * 60 + w * rx);
      Sleeping.set(b, false);
      Body.applyForce(b, at, { x: f.x / 1e6, y: f.y / 1e6 });
    }
  };

  const pointer = (e: PointerEvent) => apply(toPlane, e.clientX, e.clientY);

  const grab = (id: LooseId, e: PointerEvent) => {
    const p = pieces.get(id);
    if (!p || !stage || holds.has(e.pointerId)) return;
    const at = pointer(e);
    const { position, angle } = p.body;
    const dx = at.x - position.x;
    const dy = at.y - position.y;
    const c = Math.cos(-angle);
    const s = Math.sin(-angle);
    holds.set(e.pointerId, { piece: p, lx: dx * c - dy * s, ly: dx * s + dy * c, tx: at.x, ty: at.y });
    stage.matter.Sleeping.set(p.body, false);
    wakeStage();
  };

  const onMove = (e: PointerEvent) => {
    const hold = holds.get(e.pointerId);
    if (!hold) return;
    const at = pointer(e);
    hold.tx = at.x;
    hold.ty = at.y;
    wakeStage();
  };

  const onUp = (e: PointerEvent) => {
    const hold = holds.get(e.pointerId);
    if (!hold || !stage) return;
    holds.delete(e.pointerId);
    const b = hold.piece.body;
    if (frozen) return;
    const v = capSpeed(b.velocity.x * 60, b.velocity.y * 60);
    stage.velocity(b, v.x, v.y);
    wakeStage();
  };

  const freeze = (on: boolean) => {
    frozen = on;
    if (!stage) return;
    const { Body, Sleeping } = stage.matter;
    for (const p of pieces.values()) {
      const b = p.body;
      if (on) {
        p.saved = { vx: b.velocity.x, vy: b.velocity.y, w: b.angularVelocity };
        Body.setStatic(b, true);
        continue;
      }
      Body.setStatic(b, false);
      if (p.saved) {
        Body.setVelocity(b, { x: p.saved.vx, y: p.saved.vy });
        Body.setAngularVelocity(b, p.saved.w);
      }
      p.saved = null;
      Sleeping.set(b, false);
    }
    wakeStage();
  };

  const push = (id: LooseId, key: string) => {
    const p = pieces.get(id);
    const n = p && nudge(key, p.def.feel.mass);
    if (!p || !n || !stage || frozen) return false;
    const b = p.body;
    const at = n.high ? world(p, p.ox + p.w / 2, p.oy + p.h * 0.15) : b.position;
    stage.matter.Sleeping.set(b, false);
    stage.matter.Body.applyForce(b, at, { x: (b.mass * n.x * 60) / 1e6, y: (b.mass * n.y * 60) / 1e6 });
    wakeStage();
    return true;
  };

  void acquireStage(OWNER).then((s) => {
    if (gone) return;
    stage = s;
    build(s);
    if (frozen) freeze(true);
    offs.push(
      s.onStep(step),
      s.onFrame((alpha, dt) => {
        draw(alpha);
        return water(dt) || holds.size > 0;
      }),
      s.onCollide(OWNER, (c) => {
        const now = performance.now();
        if (c.speed < 240 || now - lastBump < 40 || c.self.body.isStatic) return;
        lastBump = now;
        o.sound.bump(Math.min(1, c.speed / 1500), c.self.body.mass > 5);
      }),
    );
    draw(1);
    slosh.q = pieces.get("jug")?.body.angle ?? 0;
    water(0);
  });

  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);

  return {
    grab,
    push,
    freeze,
    get holding() {
      return holds.size > 0;
    },
    dispose() {
      gone = true;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      for (const off of offs) off();
      holds.clear();
      releaseStage(OWNER);
    },
  };
}

export type Rig = ReturnType<typeof createRig>;
