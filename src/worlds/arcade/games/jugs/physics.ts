import Matter from "matter-js";
import { convexParts, PLINTH, polygonCentroid, rotate, type Vec } from "./geometry";
import { localWater, sloshTarget, stepSlosh, waveAmplitude, type Slosh, type Water } from "./slosh";
import type { Contact, NodeId, Pose } from "./structure";

const { Bodies, Body, Composite, Engine, Events, Sleeping } = Matter;

export type Kind = "full" | "half" | "empty";

export const FILL: Record<Kind, number> = { full: 0.9, half: 0.5, empty: 0 };
export const GRAVITY = 0.0019;
export const FLOOR_Y = PLINTH.bottom;
const PLASTIC = 1;
const WATER = 7;
const STEP = 1000 / 60;
const UNITS_PER_M = 200;
const WIND = 0.95e-5;

export interface Jug {
  id: number;
  body: Matter.Body;
  kind: Kind;
  fill: number;
  gilded: boolean;
  capped: boolean;
  slosh: Slosh;
  water: Water;
  wave: number;
  vel: Vec;
  acc: Vec;
  offset: Vec;
  floored: boolean;
}

interface LivePair {
  bodyA: Matter.Body;
  bodyB: Matter.Body;
  isActive: boolean;
  isSensor: boolean;
  contactCount: number;
  contacts: { vertex: Vec }[];
}

export interface Impact {
  jug: Jug;
  other: NodeId;
  speed: number;
  at: Vec;
}

const restitution: Record<Kind, number> = { full: 0.04, half: 0.15, empty: 0.42 };

export const massOf = (fill: number) => PLASTIC + WATER * fill;

export class World {
  readonly engine = Engine.create({
    gravity: { x: 0, y: 1, scale: GRAVITY },
    enableSleeping: true,
    positionIterations: 10,
    velocityIterations: 8,
  });
  readonly jugs: Jug[] = [];
  private readonly byBody = new Map<number, Jug>();
  private readonly plinth = Bodies.rectangle(0, (PLINTH.top + PLINTH.bottom) / 2, PLINTH.right - PLINTH.left, PLINTH.bottom - PLINTH.top, {
    isStatic: true,
    friction: 0.9,
    chamfer: { radius: 2 },
  });
  private readonly floor = Bodies.rectangle(0, FLOOR_Y + 200, 8000, 400, { isStatic: true, friction: 0.8 });
  private readonly memory = new Map<string, Contact>();
  private nextId = 1;
  onImpact: (impact: Impact) => void = () => {};

  constructor() {
    Composite.add(this.engine.world, [this.plinth, this.floor]);
    Events.on(this.engine, "collisionStart", this.collide);
  }

  private readonly collide = (e: Matter.IEventCollision<Matter.Engine>) => {
    for (const pair of e.pairs as unknown as LivePair[]) {
      const a = pair.bodyA.parent;
      const b = pair.bodyB.parent;
      const speed = Math.hypot(a.velocity.x - b.velocity.x, a.velocity.y - b.velocity.y);
      const at = pair.contacts[0]?.vertex ?? a.position;
      const ja = this.byBody.get(a.id);
      const jb = this.byBody.get(b.id);
      if (ja) this.onImpact({ jug: ja, other: this.nodeOf(b), speed, at: { x: at.x, y: at.y } });
      if (jb && !ja) this.onImpact({ jug: jb, other: this.nodeOf(a), speed, at: { x: at.x, y: at.y } });
    }
  };

  add(kind: Kind, gilded: boolean, com: Vec, angle: number, velocity: Vec, spin: number): Jug {
    const parts = convexParts().map((poly) => {
      const c = polygonCentroid(poly);
      return Bodies.fromVertices(c.x, c.y, [poly]);
    });
    const fill = FILL[kind];
    const body = Body.create({
      parts,
      friction: 0.75,
      frictionStatic: 1.2,
      restitution: restitution[kind],
      sleepThreshold: 50,
    });
    const offset = { x: body.position.x, y: body.position.y };
    Body.setMass(body, massOf(fill));
    Body.setPosition(body, com);
    Body.setAngle(body, angle);
    Body.setVelocity(body, velocity);
    Body.setAngularVelocity(body, spin);
    const jug: Jug = {
      id: this.nextId++,
      body,
      kind,
      fill,
      gilded,
      capped: true,
      slosh: { tilt: 0, rate: 0 },
      water: localWater(fill, 0, angle),
      wave: 0,
      vel: { x: velocity.x * 60, y: velocity.y * 60 },
      acc: { x: 0, y: 0 },
      offset,
      floored: false,
    };
    this.jugs.push(jug);
    this.byBody.set(body.id, jug);
    Composite.add(this.engine.world, body);
    return jug;
  }

  remove(jug: Jug) {
    Composite.remove(this.engine.world, jug.body);
    this.byBody.delete(jug.body.id);
    this.jugs.splice(this.jugs.indexOf(jug), 1);
    for (const [key, c] of this.memory) if (c.a === jug.id || c.b === jug.id) this.memory.delete(key);
  }

  clear() {
    for (const jug of [...this.jugs]) this.remove(jug);
  }

  dispose() {
    Events.off(this.engine, "collisionStart", this.collide);
    Composite.clear(this.engine.world, false);
    Engine.clear(this.engine);
    this.jugs.length = 0;
    this.byBody.clear();
    this.memory.clear();
  }

  setFill(jug: Jug, fill: number) {
    jug.fill = Math.max(0, fill);
    Body.setMass(jug.body, massOf(jug.fill));
  }

  wake() {
    for (const jug of this.jugs) Sleeping.set(jug.body, false);
  }

  step(wind: number, timeScale: number) {
    this.engine.timing.timeScale = timeScale;
    const dt = (STEP * timeScale) / 1000;
    for (const jug of this.jugs) {
      const b = jug.body;
      const vx = b.velocity.x * 60;
      const vy = b.velocity.y * 60;
      if (dt > 0) {
        const ax = (vx - jug.vel.x) / dt / UNITS_PER_M;
        const ay = (vy - jug.vel.y) / dt / UNITS_PER_M;
        jug.acc.x += (Math.max(-40, Math.min(40, ax)) - jug.acc.x) * 0.3;
        jug.acc.y += (Math.max(-40, Math.min(40, ay)) - jug.acc.y) * 0.3;
      }
      jug.vel.x = vx;
      jug.vel.y = vy;
      const target = sloshTarget(jug.acc.x, jug.acc.y);
      stepSlosh(jug.slosh, target, dt, jug.fill);
      jug.wave = waveAmplitude(jug.slosh, target);
      jug.water = localWater(jug.fill, jug.slosh.tilt, b.angle);
      if (b.isSleeping) continue;
      if (jug.fill > 0 && jug.water.poly.length) {
        const r = rotate({ x: jug.water.centroid.x - jug.offset.x, y: jug.water.centroid.y - jug.offset.y }, b.angle);
        b.torque += r.x * WATER * jug.fill * GRAVITY;
      }
      if (wind !== 0) {
        const extent = b.bounds.max.y - b.bounds.min.y;
        const lift = 1 + Math.max(0, FLOOR_Y - b.position.y) / 500;
        b.force.x += wind * WIND * extent * lift;
      }
    }
    Engine.update(this.engine, STEP);
    this.remember();
  }

  contacts(): Contact[] {
    return [...this.memory.values()];
  }

  poses(): Pose[] {
    return this.jugs.map((j) => ({
      id: j.id,
      x: j.body.position.x,
      y: j.body.position.y,
      angle: j.body.angle,
      top: j.body.bounds.min.y,
      fill: j.fill,
      gilded: j.gilded,
    }));
  }

  asleep(jug: Jug) {
    return jug.body.isSleeping;
  }

  private nodeOf(body: Matter.Body): NodeId {
    if (body === this.plinth) return "plinth";
    if (body === this.floor) return "floor";
    return this.byBody.get(body.id)!.id;
  }

  private still(node: NodeId) {
    if (typeof node !== "number") return true;
    return this.jugs.find((j) => j.id === node)?.body.isSleeping ?? false;
  }

  private remember() {
    const seen = new Set<string>();
    for (const pair of this.engine.pairs.list as unknown as LivePair[]) {
      if (!pair.isActive || pair.isSensor || pair.contactCount === 0) continue;
      const a = this.nodeOf(pair.bodyA.parent);
      const b = this.nodeOf(pair.bodyB.parent);
      if (a === b) continue;
      let y = 0;
      for (let i = 0; i < pair.contactCount; i++) y += pair.contacts[i].vertex.y;
      const key = `${a}:${b}`;
      seen.add(key);
      this.memory.set(key, { a, b, y: y / pair.contactCount });
    }
    for (const [key, c] of this.memory) if (!seen.has(key) && !(this.still(c.a) && this.still(c.b))) this.memory.delete(key);
    for (const jug of this.jugs) {
      jug.floored = [...this.memory.values()].some((c) => (c.a === jug.id && c.b === "floor") || (c.b === jug.id && c.a === "floor"));
    }
  }
}
