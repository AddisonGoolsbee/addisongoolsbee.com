import {
  BALL_R,
  G,
  HAND_Y,
  SCOOP,
  arcAt,
  arcBetween,
  arcVelocity,
  handX,
  scoopAt,
  type Arc,
  type Hand,
  type Point,
} from "./physics";
import {
  ADD_AT,
  MAX_BALLS,
  assistFor,
  beatOf,
  catchPoints,
  catchWindow,
  type CatchWindow,
  flightTime,
  openArrival,
  snapArrival,
} from "./rhythm";

export type Phase = "ready" | "playing" | "dropped" | "over";

export interface Ball {
  id: number;
  mode: "held" | "flying" | "loose";
  hand: Hand;
  arc: Arc;
  from: Point;
  pressAt: number;
  launch: number;
  arrive: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  tossed: boolean;
  grabbedAt: number | null;
}

export interface Miss {
  hand: Hand;
  early: number | null;
  late: number | null;
  window: CatchWindow;
}

export type JuggleEvent =
  | { kind: "start" }
  | { kind: "throw"; hand: Hand; ball: Ball }
  | { kind: "catch"; hand: Hand; ball: Ball; perfect: boolean; points: number; combo: number }
  | { kind: "whiff"; hand: Hand; cost: number }
  | { kind: "fumble"; hand: Hand; ball: Ball; early: number }
  | { kind: "add"; hand: Hand; ball: Ball }
  | { kind: "drop"; ball: Ball; score: number; lives: number }
  | { kind: "recover"; lives: number }
  | { kind: "bounce"; ball: Ball; speed: number }
  | { kind: "over"; score: number };

const WHIFF_LOCK = 0.25;
const SETTLE = 0.8;
const LATE_READ = 0.8;
const GUIDE_CATCHES = 2;
const GUIDE_LEAD = 0.6;
const TOSS_X = 2.4;
export const LIVES = 3;

export class Juggle {
  time = 0;
  phase: Phase = "ready";
  score = 0;
  lives = LIVES;
  catches = 0;
  combo = 0;
  bestCombo = 0;
  perfects = 0;
  strays = 0;
  strayCost = 0;
  balls: Ball[] = [];
  events: JuggleEvent[] = [];
  lockedUntil: [number, number] = [0, 0];
  droppedAt = 0;
  miss: Miss | null = null;
  private beat = beatOf(1);
  private anchor = 0;
  private nextId = 0;
  private missedAt = 0;
  private fumbled = false;

  constructor(private random: () => number = Math.random) {
    this.balls.push(this.ball(1));
  }

  get count() {
    return this.balls.length;
  }

  window() {
    return catchWindow(this.catches);
  }

  press(hand: Hand) {
    if (this.phase === "ready") return this.start();
    if (this.phase === "dropped") return this.readLate(hand);
    if (this.phase !== "playing" || this.fumbled || this.time < this.lockedUntil[hand]) return;
    const w = this.window();
    const mine = this.balls.filter((b) => b.mode === "flying" && b.hand === hand && b.grabbedAt === null);
    const due = mine
      .filter((b) => this.time >= b.arrive - w.early && this.time <= b.arrive + w.late)
      .sort((a, b) => Math.abs(this.time - a.arrive) - Math.abs(this.time - b.arrive))[0];
    if (!due) {
      const incoming = mine.sort((a, b) => a.arrive - b.arrive)[0];
      this.combo = 0;
      if (incoming) {
        incoming.grabbedAt = this.time;
        this.fumbled = true;
        this.lockedUntil[hand] = incoming.arrive + w.late;
        this.events.push({ kind: "fumble", hand, ball: incoming, early: incoming.arrive - this.time });
      } else {
        const cost = Math.min(this.score, this.count);
        this.score -= cost;
        this.strays++;
        this.strayCost += cost;
        this.lockedUntil[hand] = this.time + WHIFF_LOCK;
        this.events.push({ kind: "whiff", hand, cost });
      }
      return;
    }
    const perfect = Math.abs(this.time - due.arrive) <= w.perfect;
    this.catches++;
    if (perfect) this.perfects++;
    this.combo++;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const points = catchPoints(this.count, perfect, this.combo);
    this.score += points;
    this.events.push({ kind: "catch", hand, ball: due, perfect, points, combo: this.combo });
    this.throwBall(due, hand);
    if (this.count < MAX_BALLS && this.catches >= ADD_AT[this.count - 1]) this.addBall();
  }

  advance(dt: number) {
    this.time += dt;
    if (this.phase === "playing") {
      const late = this.window().late;
      const missed = this.balls.find((b) => b.mode === "flying" && this.time > b.arrive + late);
      if (missed) this.drop(missed);
    }
    if (this.phase === "dropped" || this.phase === "over") this.tumble(dt);
    if (this.phase === "dropped" && this.time - this.droppedAt >= SETTLE) {
      if (this.lives > 0) this.recover();
      else {
        this.phase = "over";
        this.events.push({ kind: "over", score: this.score });
      }
    }
  }

  position(b: Ball, t = this.time): Point {
    if (b.mode === "loose") return { x: b.x, y: b.y };
    if (b.mode === "held") return { x: handX(b.hand, "catch"), y: HAND_Y };
    if (t < b.launch) return scoopAt(b.from, arcAt(b.arc, b.launch), (t - b.pressAt) / (b.launch - b.pressAt));
    return arcAt(b.arc, t);
  }

  zone(): [boolean, boolean] {
    const w = this.window();
    const near = (hand: Hand) =>
      this.phase === "playing" &&
      this.balls.some((b) => b.mode === "flying" && b.hand === hand && b.grabbedAt === null && Math.abs(this.time - b.arrive) <= Math.min(w.early, w.late) * 0.5);
    return [near(0), near(1)];
  }

  guiding() {
    return (
      this.phase === "playing" &&
      this.catches < GUIDE_CATCHES &&
      this.balls.some((b) => b.mode === "flying" && b.grabbedAt === null && b.arrive - this.time < GUIDE_LEAD && b.arrive > this.time)
    );
  }

  drain() {
    const out = this.events;
    this.events = [];
    return out;
  }

  private start() {
    this.phase = "playing";
    this.events.push({ kind: "start" });
    const ball = this.balls[0];
    this.throwBall(ball, ball.hand);
    this.anchor = ball.arrive;
  }

  private ball(hand: Hand): Ball {
    const origin = { x: handX(hand, "throw"), y: HAND_Y };
    return {
      id: this.nextId++,
      mode: "held",
      hand,
      arc: arcBetween(0, origin, origin, 1),
      from: origin,
      pressAt: 0,
      launch: 0,
      arrive: 0,
      x: origin.x,
      y: origin.y,
      vx: 0,
      vy: 0,
      spin: (this.random() < 0.5 ? -1 : 1) * (5 + this.random() * 5),
      tossed: false,
      grabbedAt: null,
    };
  }

  private inFlight(except?: Ball) {
    return this.balls.filter((b) => b !== except && b.mode === "flying").map((b) => b.arrive);
  }

  private throwBall(b: Ball, hand: Hand) {
    const to: Hand = hand ? 0 : 1;
    const raw = this.time + flightTime(this.count);
    const launch = this.time + SCOOP;
    const arrive = snapArrival(raw, launch, this.inFlight(b), this.beat, this.anchor, assistFor(this.catches));
    b.from = this.position(b);
    b.pressAt = this.time;
    b.launch = launch;
    b.arrive = arrive;
    b.arc = arcBetween(launch, { x: handX(hand, "throw"), y: HAND_Y }, { x: handX(to, "catch"), y: HAND_Y }, arrive - launch);
    b.hand = to;
    b.mode = "flying";
    b.tossed = false;
    b.grabbedAt = null;
    this.events.push({ kind: "throw", hand, ball: b });
  }

  private addBall() {
    const balls = this.count + 1;
    const flight = flightTime(balls);
    const others = this.inFlight();
    const arrive = openArrival(this.time + 1.25, flight, [...others, ...others.map((o) => o + flight)]);
    const nearest = this.balls
      .filter((b) => b.mode === "flying")
      .sort((a, b) => Math.abs(a.arrive - arrive) - Math.abs(b.arrive - arrive))[0];
    const hand: Hand = nearest && nearest.hand === 0 ? 1 : 0;
    const b = this.ball(hand);
    const from = { x: (hand ? 1 : -1) * TOSS_X, y: HAND_Y + 0.3 };
    b.mode = "flying";
    b.tossed = true;
    b.from = from;
    b.pressAt = this.time;
    b.launch = this.time;
    b.arrive = arrive;
    b.arc = arcBetween(this.time, from, { x: handX(hand, "catch"), y: HAND_Y }, arrive - this.time);
    this.balls.push(b);
    this.beat = beatOf(balls);
    this.anchor = arrive;
    this.events.push({ kind: "add", hand, ball: b });
  }

  private readLate(hand: Hand) {
    const miss = this.miss!;
    if (miss.early !== null || miss.late !== null || hand !== miss.hand || this.time - this.missedAt > LATE_READ) return;
    miss.late = this.time - this.missedAt;
  }

  private recover() {
    this.balls = [this.ball(1)];
    this.beat = beatOf(1);
    this.fumbled = false;
    this.lockedUntil = [0, 0];
    this.phase = "ready";
    this.events.push({ kind: "recover", lives: this.lives });
  }

  private drop(missed: Ball) {
    this.lives--;
    this.phase = "dropped";
    this.droppedAt = this.time;
    this.missedAt = missed.arrive;
    this.miss = {
      hand: missed.hand,
      early: missed.grabbedAt === null ? null : missed.arrive - missed.grabbedAt,
      late: null,
      window: this.window(),
    };
    for (const b of this.balls) {
      const p = this.position(b);
      const v = b.mode === "flying" && this.time >= b.launch ? arcVelocity(b.arc, this.time) : { x: 0, y: 0 };
      Object.assign(b, { mode: "loose", x: p.x, y: p.y, vx: v.x, vy: v.y });
    }
    this.combo = 0;
    this.events.push({ kind: "drop", ball: missed, score: this.score, lives: this.lives });
  }

  private tumble(dt: number) {
    for (const b of this.balls) {
      b.vy -= G * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < BALL_R && b.vy < 0) {
        const speed = -b.vy;
        b.y = BALL_R;
        b.vy = speed > 0.6 ? speed * 0.45 : 0;
        b.vx *= 0.7;
        b.spin *= 0.6;
        if (speed > 0.6) this.events.push({ kind: "bounce", ball: b, speed });
      }
    }
  }
}
