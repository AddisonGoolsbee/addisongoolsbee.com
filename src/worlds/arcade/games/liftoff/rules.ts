export type Phase = "ready" | "count" | "race" | "won" | "lost";
export type Cause = "early" | "beaten" | null;
export type LiftoffEvent =
  | { kind: "count"; n: number }
  | { kind: "go" }
  | { kind: "pump"; side: number; vel: number }
  | { kind: "sputter" }
  | { kind: "rival" }
  | { kind: "won"; heat: number }
  | { kind: "lost"; cause: Cause; score: number };

export const GOAL = 18;
export const PUMP = 1.05;
export const DRAG = 1.4;
export const SPUTTER = 0.55;
export const COUNT = 3;
export const BREAK = 1.8;
export const GRACE = 0.6;

export const rivalRate = (heat: number) => 4.6 + (heat - 1) * 0.65;

export interface Craft {
  alt: number;
  vel: number;
}

export class Liftoff {
  phase: Phase = "ready";
  heat = 0;
  wins = 0;
  me: Craft = { alt: 0, vel: 0 };
  rival: Craft = { alt: 0, vel: 0 };
  cause: Cause = null;
  clock = 0;
  pumps = 0;
  raced = 0;
  private last = -1;
  private nextRival = 0;
  private counted = 0;
  private events: LiftoffEvent[] = [];

  constructor(private rnd: () => number = Math.random) {}

  private begin() {
    this.heat++;
    this.phase = "count";
    this.clock = 0;
    this.counted = 0;
    this.pumps = 0;
    this.last = -1;
    this.me = { alt: 0, vel: 0 };
    this.rival = { alt: 0, vel: 0 };
    this.cause = null;
  }

  private step(c: Craft, dt: number) {
    c.vel -= c.vel * DRAG * dt;
    c.alt += c.vel * dt;
  }

  advance(dt: number) {
    if (this.phase === "ready" || this.phase === "lost") return;
    this.clock += dt;
    if (this.phase === "won") {
      if (this.clock >= BREAK) this.begin();
      return;
    }
    if (this.phase === "count") {
      while (this.counted < COUNT && this.clock >= this.counted) {
        this.events.push({ kind: "count", n: COUNT - this.counted });
        this.counted++;
      }
      if (this.clock >= COUNT) {
        this.phase = "race";
        this.clock = 0;
        this.nextRival = 0.18;
        this.events.push({ kind: "go" });
      }
      return;
    }
    const rate = rivalRate(this.heat);
    while (this.clock >= this.nextRival) {
      this.rival.vel += PUMP;
      this.nextRival += (1 / rate) * (0.75 + this.rnd() * 0.5);
      this.events.push({ kind: "rival" });
    }
    this.step(this.me, dt);
    this.step(this.rival, dt);
    if (this.me.alt >= GOAL) {
      this.phase = "won";
      this.wins++;
      this.raced = this.clock;
      this.clock = 0;
      this.events.push({ kind: "won", heat: this.heat });
    } else if (this.rival.alt >= GOAL) {
      this.phase = "lost";
      this.cause = "beaten";
      this.events.push({ kind: "lost", cause: "beaten", score: this.wins });
    }
  }

  press(side: number) {
    if (this.phase === "ready") return this.begin();
    if (this.phase === "count") {
      if (this.clock < GRACE) return;
      this.phase = "lost";
      this.cause = "early";
      this.events.push({ kind: "lost", cause: "early", score: this.wins });
      return;
    }
    if (this.phase !== "race") return;
    if (side === this.last) {
      this.me.vel *= SPUTTER;
      this.events.push({ kind: "sputter" });
    } else {
      this.me.vel += PUMP;
      this.pumps++;
      this.events.push({ kind: "pump", side, vel: this.me.vel });
    }
    this.last = side;
  }

  take() {
    const out = this.events;
    this.events = [];
    return out;
  }
}
