export type Phase = "ready" | "swing" | "stopped" | "over";
export type Motion = "steady" | "swing" | "stutter";
export type NeedleEvent = { kind: "hit"; points: number; perfect: boolean; err: number } | { kind: "miss"; err: number } | { kind: "over"; score: number };

export const LIVES = 3;
export const HOLD = 0.6;

export const speedFor = (level: number) => Math.min(1.9, 0.55 + level * 0.075);
export const halfFor = (level: number) => Math.max(0.035, 0.2 * Math.pow(0.9, level - 1));
export const motionFor = (level: number): Motion => (level >= 9 && level % 2 === 1 ? "stutter" : level >= 5 && level % 3 !== 0 ? "swing" : "steady");

export function pointsFor(err: number, half: number, streak: number) {
  const perfect = err <= half * 0.25;
  const base = Math.round(100 * (1 - err / half)) + (perfect ? 50 : 0);
  return { points: Math.round(base * (1 + streak * 0.1)), perfect };
}

export class Needle {
  phase: Phase = "ready";
  level = 1;
  score = 0;
  lives = LIVES;
  streak = 0;
  angle = -1;
  center = 0.3;
  half = halfFor(1);
  motion: Motion = "steady";
  private cycle = 0;
  private dir = 1;
  private gear = 1;
  private held = 0;
  private events: NeedleEvent[] = [];

  constructor(private rnd: () => number = Math.random) {}

  private place() {
    this.half = halfFor(this.level);
    this.motion = motionFor(this.level);
    this.cycle = Math.acos(Math.max(-1, Math.min(1, -this.angle))) / (Math.PI * 2);
    const room = 1 - this.half - 0.05;
    let center = 0;
    do center = (this.rnd() * 2 - 1) * room;
    while (Math.abs(center - this.angle) < 0.5);
    this.center = center;
  }

  advance(dt: number) {
    if (this.phase === "stopped") {
      this.held += dt;
      if (this.held >= HOLD) this.phase = "swing";
      return;
    }
    if (this.phase !== "swing") return;
    const speed = speedFor(this.level);
    if (this.motion === "swing") {
      this.cycle = (this.cycle + dt * speed * 0.5) % 1;
      this.angle = -Math.cos(this.cycle * Math.PI * 2);
      return;
    }
    this.angle += this.dir * dt * speed * 2 * this.gear;
    if (Math.abs(this.angle) >= 1) {
      this.angle = Math.sign(this.angle);
      this.dir = -this.angle;
      this.gear = this.motion === "stutter" ? 0.6 + this.rnd() * 1.1 : 1;
    }
  }

  stop() {
    if (this.phase === "over" || this.phase === "stopped") return;
    if (this.phase === "ready") {
      this.phase = "swing";
      this.place();
      return;
    }
    const err = Math.abs(this.angle - this.center);
    this.phase = "stopped";
    this.held = 0;
    if (err <= this.half) {
      const { points, perfect } = pointsFor(err, this.half, this.streak);
      this.score += points;
      this.streak++;
      this.level++;
      this.events.push({ kind: "hit", points, perfect, err });
      this.place();
      return;
    }
    this.streak = 0;
    this.lives--;
    this.events.push({ kind: "miss", err });
    if (this.lives <= 0) {
      this.phase = "over";
      this.events.push({ kind: "over", score: this.score });
    } else this.place();
  }

  take() {
    const out = this.events;
    this.events = [];
    return out;
  }
}
