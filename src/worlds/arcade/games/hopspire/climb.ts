import { BELL, BELL_RADIUS, SECTIONS, SHAPES, SPARKS, START, sectionAt } from "./mountain";
import { createRig, footY, LEG, step, STEP, type Input, type Rig, type RigEvent } from "./rig";
import { Terrain } from "./terrain";

export const FALL = 4;
const TRAIL_EVERY = 30;
const TRAIL_MAX = 3000;

export interface Fall {
  from: number;
  to: number;
  section: number;
}

export interface Saved {
  v: 1;
  x: number;
  y: number;
  time: number;
  peak: number;
  started: boolean;
  done: boolean;
  attempts: number[];
  falls: number[];
  fallen: number;
  longest: number;
  trail: number[];
  sparks: number[];
}

export type ClimbEvent =
  | RigEvent
  | { kind: "fall"; drop: number; section: number }
  | { kind: "summit"; time: number }
  | { kind: "enter"; section: number }
  | { kind: "spark"; index: number };

export const terrain = new Terrain(SHAPES);
export const blank = () => SECTIONS.map(() => 0);
export const touchesBell = (r: Rig) => Math.hypot(r.x - BELL[0], r.y + 0.4 - BELL[1]) < BELL_RADIUS + 0.5;

export class Climb {
  rig: Rig;
  time = 0;
  ticks = 0;
  peak = 0;
  started = false;
  done = false;
  attempts: number[] = SECTIONS.map((_, i) => (i === 0 ? 1 : 0));
  falls: number[] = blank();
  fallen = 0;
  longest = 0;
  trail: number[] = [];
  sparks = new Set<number>();
  lastFoot: number;
  rest: [number, number];
  section = 0;
  readonly events: ClimbEvent[] = [];
  private stepEvents: RigEvent[] = [];

  constructor(saved?: Saved | null) {
    if (saved) {
      this.rig = createRig(saved.x, saved.y);
      this.time = saved.time;
      this.peak = saved.peak;
      this.started = saved.started;
      this.done = saved.done;
      this.attempts = saved.attempts.slice();
      this.falls = saved.falls.slice();
      this.fallen = saved.fallen;
      this.longest = saved.longest;
      this.trail = saved.trail.slice();
      this.sparks = new Set(saved.sparks);
    } else this.rig = createRig(START[0], START[1]);
    this.lastFoot = this.rig.y - LEG;
    this.rest = [this.rig.x, this.lastFoot];
    this.section = sectionAt(this.lastFoot);
    if (!this.trail.length) this.mark();
  }

  get height() {
    return Math.max(0, footY(this.rig));
  }

  private mark() {
    this.trail.push(Math.round(this.rig.x * 10), Math.round(this.rig.y * 10));
    if (this.trail.length > TRAIL_MAX * 2) this.trail = this.trail.filter((_, i) => i % 4 < 2);
  }

  private contact(y: number) {
    const drop = this.lastFoot - y;
    const was = sectionAt(this.lastFoot);
    const now = sectionAt(y);
    if (drop > FALL) {
      this.falls[was]++;
      this.fallen += drop;
      this.longest = Math.max(this.longest, drop);
      this.events.push({ kind: "fall", drop, section: was });
    }
    if (now > this.section) for (let i = this.section + 1; i <= now; i++) this.attempts[i]++;
    if (now !== this.section) this.events.push({ kind: "enter", section: now });
    this.section = now;
    this.lastFoot = y;
  }

  tick(input: Input) {
    if (!this.started && (input.hold || input.aim !== 0)) this.started = true;
    const ev = this.stepEvents;
    ev.length = 0;
    step(this.rig, input, terrain, ev);
    this.ticks++;
    if (this.started && !this.done) this.time += STEP;
    for (const e of ev) {
      this.events.push(e);
      if (e.kind === "plant" || e.kind === "hop") {
        this.contact(e.y);
        if (this.rig.ny > 0.7) this.rest = [e.x, e.y];
      }
    }
    const h = this.height;
    if (h > this.peak) this.peak = h;
    for (let i = 0; i < SPARKS.length; i++)
      if (!this.sparks.has(i) && Math.hypot(this.rig.x - SPARKS[i][0], this.rig.y - SPARKS[i][1]) < 1.1) {
        this.sparks.add(i);
        this.events.push({ kind: "spark", index: i });
      }
    if (this.ticks % TRAIL_EVERY === 0 && this.started && !this.done) this.mark();
    if (!this.done && touchesBell(this.rig)) {
      this.done = true;
      this.peak = Math.max(this.peak, BELL[1]);
      this.mark();
      this.events.push({ kind: "summit", time: this.time });
    }
  }

  drain() {
    return this.events.splice(0);
  }

  save(): Saved {
    return {
      v: 1,
      x: this.rest[0],
      y: this.rest[1],
      time: this.time,
      peak: this.peak,
      started: this.started,
      done: this.done,
      attempts: this.attempts,
      falls: this.falls,
      fallen: this.fallen,
      longest: this.longest,
      trail: this.trail,
      sparks: [...this.sparks],
    };
  }
}

export const score = (c: Climb) => Math.floor(c.peak);
