import type { Juggle, JuggleEvent } from "./engine";
import { CATCH_X, HAND_Y, type Hand } from "./physics";

export const BALL_COLORS = ["#ffcf3f", "#2dd4bf", "#ff4d6d", "#6fe9ff", "#a26bff", "#7fe283", "#ff9f43", "#ff8fd8", "#fff1c9"];
export const ballColor = (id: number) => BALL_COLORS[id % BALL_COLORS.length];

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  color: string;
  rot: number;
  spin: number;
}

export interface Popup {
  x: number;
  y: number;
  text: string;
  color: string;
  age: number;
  life: number;
  size: number;
}

export interface Ripple {
  x: number;
  y: number;
  age: number;
  life: number;
  color: string;
  reach: number;
}

export interface HandMotion {
  x: number;
  vx: number;
  y: number;
  vy: number;
  whiff: number;
  glow: number;
}

const spring = (m: HandMotion, dt: number) => {
  m.vx += (-260 * m.x - 18 * m.vx) * dt;
  m.vy += (-300 * m.y - 16 * m.vy) * dt;
  m.x += m.vx * dt;
  m.y += m.vy * dt;
};

export class Effects {
  particles: Particle[] = [];
  popups: Popup[] = [];
  ripples: Ripple[] = [];
  hands: [HandMotion, HandMotion] = [this.motion(), this.motion()];
  squash = new Map<number, number>();
  shake = 0;
  flash = 0;
  banner: { text: string; age: number } | null = null;
  slow = 0;
  clock = 0;

  constructor(private calm: boolean) {}

  timeScale() {
    return this.slow > 0 ? 0.35 : 1;
  }

  apply(events: JuggleEvent[], j: Juggle) {
    for (const e of events) {
      if (e.kind === "catch") this.caught(e.hand, e.ball.id, e.perfect, e.points, e.combo);
      else if (e.kind === "throw") this.hands[e.hand].vx += 2.2;
      else if (e.kind === "whiff") this.strayed(e.hand, e.cost);
      else if (e.kind === "fumble") this.fumbled(e.hand);
      else if (e.kind === "add") this.banner = { text: `${j.count} balls!`, age: 0 };
      else if (e.kind === "drop") this.dropped(j.position(e.ball));
      else if (e.kind === "bounce") this.shake = Math.max(this.shake, this.calm ? 0 : Math.min(0.5, e.speed * 0.06));
    }
  }

  step(dt: number) {
    this.clock += dt;
    for (const p of this.particles) {
      p.age += dt;
      p.vy -= 6 * dt;
      p.vx *= 1 - 1.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
    }
    this.particles = this.particles.filter((p) => p.age < p.life);
    for (const p of this.popups) p.age += dt;
    this.popups = this.popups.filter((p) => p.age < p.life);
    for (const r of this.ripples) r.age += dt;
    this.ripples = this.ripples.filter((r) => r.age < r.life);
    for (const h of this.hands) {
      spring(h, Math.min(dt, 1 / 30));
      h.whiff = Math.max(0, h.whiff - dt * 3);
      h.glow = Math.max(0, h.glow - dt * 4);
    }
    if (this.banner && (this.banner.age += dt) > 1.6) this.banner = null;
    this.shake = Math.max(0, this.shake - dt * 2.5);
    this.flash = Math.max(0, this.flash - dt * 3);
    this.slow = Math.max(0, this.slow - dt);
  }

  private motion(): HandMotion {
    return { x: 0, vx: 0, y: 0, vy: 0, whiff: 0, glow: 0 };
  }

  private caught(hand: Hand, id: number, perfect: boolean, points: number, combo: number) {
    const x = (hand ? 1 : -1) * CATCH_X;
    const color = ballColor(id);
    const m = this.hands[hand];
    m.vy -= perfect ? 1.4 : 1.1;
    m.glow = 1;
    this.squash.set(id, this.clock);
    const count = this.calm ? 5 : perfect ? 16 : 9;
    for (let i = 0; i < count; i++) {
      const a = Math.PI * (0.15 + 0.7 * Math.random());
      const v = 1.2 + Math.random() * (perfect ? 2.4 : 1.4);
      this.particles.push({
        x,
        y: HAND_Y + 0.05,
        vx: Math.cos(a) * v * (Math.random() < 0.5 ? -1 : 1),
        vy: Math.sin(a) * v,
        age: 0,
        life: 0.45 + Math.random() * 0.35,
        size: 0.025 + Math.random() * 0.03,
        color: perfect && i % 3 === 0 ? "#ffffff" : color,
        rot: Math.random() * 6,
        spin: (Math.random() - 0.5) * 20,
      });
    }
    this.ripples.push({ x, y: HAND_Y, age: 0, life: 0.5, color, reach: perfect ? 0.55 : 0.35 });
    this.popups.push({ x, y: HAND_Y + 0.28, text: `+${points}`, color, age: 0, life: 0.8, size: perfect ? 30 : 24 });
    if (perfect) this.popups.push({ x, y: HAND_Y + 0.5, text: "perfect", color: "#ffffff", age: 0, life: 0.7, size: 18 });
    if (combo > 0 && combo % 10 === 0) {
      this.banner = { text: `combo ×${1 + combo / 10}`, age: 0 };
      this.flash = this.calm ? 0 : 0.35;
    }
  }

  private whiffed(hand: Hand) {
    const m = this.hands[hand];
    m.whiff = 1;
    m.vx += (Math.random() < 0.5 ? -1 : 1) * 1.6;
  }

  private strayed(hand: Hand, cost: number) {
    this.whiffed(hand);
    const x = (hand ? 1 : -1) * CATCH_X;
    this.popups.push({ x, y: HAND_Y + 0.32, text: cost ? `stray −${cost}` : "stray", color: "#ff4d6d", age: 0, life: 0.8, size: 20 });
  }

  private fumbled(hand: Hand) {
    this.whiffed(hand);
    const x = (hand ? 1 : -1) * CATCH_X;
    this.ripples.push({ x, y: HAND_Y, age: 0, life: 0.45, color: "#ff4d6d", reach: 0.3 });
    this.popups.push({ x, y: HAND_Y + 0.32, text: "too early", color: "#ff4d6d", age: 0, life: 0.9, size: 22 });
  }

  private dropped(at: { x: number; y: number }) {
    this.slow = this.calm ? 0 : 0.5;
    this.shake = this.calm ? 0 : 1;
    this.popups.push({ x: at.x, y: Math.max(at.y, HAND_Y) + 0.4, text: "drop!", color: "#ff4d6d", age: 0, life: 1.4, size: 40 });
  }
}
