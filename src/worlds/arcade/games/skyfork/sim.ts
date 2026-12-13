export const W = 100;
export const GROUND = 75;
export const STEP = 1 / 60;
export const SPEED = 30;
export const DASH_SPEED = 95;
export const DASH_TIME = 0.16;
export const DASH_COOLDOWN = 1.1;
export const STUN = 1.5;
export const HAIL_STUN = 0.75;
export const STRIKE_R = 7;
export const ROD_R = 16;
export const REACH = 3.2;
export const SPARK_LIFE = 5;
export const STORM_CAP = 55;
export const SWELL_AT = 15;
export const POUR_AT = 30;
export const LIVES = 3;
export const RESULT = 2.2;

export type Who = "me" | "rival";
export type Input = { dir: -1 | 0 | 1; dash: boolean };
export type Phase = "ready" | "storm" | "result" | "over";

export interface Tip {
  x: number;
  y: number;
  ox: number;
  oy: number;
  vx: number;
  vy: number;
  life: number;
}
export interface Bolt {
  id: number;
  tips: Tip[];
  segs: [number, number, number, number][];
  strike: number;
  sx: number;
}
export interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  wait: number;
}
export interface Runner {
  who: Who;
  x: number;
  vx: number;
  facing: 1 | -1;
  stun: number;
  dash: number;
  cool: number;
  rod: boolean;
  sparks: number;
  total: number;
}
export interface Ball {
  x: number;
  dir: 1 | -1;
  warn: number;
}
export interface Hail {
  x: number;
  warn: number;
}
export interface Gust {
  dir: 1 | -1;
  warn: number;
  left: number;
}
export interface Rod {
  x: number;
  life: number;
}

export interface Feature {
  storm: number;
  name: string;
  line: string;
}

export const FEATURES: Feature[] = [
  { storm: 1, name: "First storm", line: "Grab the sparks. Stay out from under the bolts." },
  { storm: 2, name: "Wind", line: "Gusts shove you and the sparks around" },
  { storm: 3, name: "Ball lightning", line: "It rolls along the ground. Dash through it" },
  { storm: 4, name: "Hail", line: "Watch for the shadows" },
  { storm: 5, name: "Lightning rod", line: "Carry one: the next bolt near you pays out" },
  { storm: 6, name: "Twin bolts", line: "They come in pairs now" },
  { storm: 7, name: "The rival's quick now", line: "Every storm from here is faster" },
];

export const featureOf = (storm: number) => FEATURES.reduce((f, x) => (storm >= x.storm ? x : f), FEATURES[0]);
export const targetOf = (storm: number) => (storm === 1 ? 8 : Math.min(32, 20 + 2 * (storm - 2)));

export type Event =
  | { kind: "storm"; storm: number; fresh: boolean }
  | { kind: "swell" }
  | { kind: "pour" }
  | { kind: "bolt" }
  | { kind: "strike"; x: number; shed: number; rod: Who | null }
  | { kind: "stun"; who: Who; cause: "bolt" | "ball" | "hail"; drop: number }
  | { kind: "spark"; who: Who; x: number }
  | { kind: "dash"; who: Who }
  | { kind: "gust"; dir: 1 | -1 }
  | { kind: "ball"; dir: 1 | -1 }
  | { kind: "hail" }
  | { kind: "rod"; x: number }
  | { kind: "rodPick"; who: Who }
  | { kind: "end"; won: boolean; mine: number; theirs: number; bonus: number }
  | { kind: "life"; lives: number }
  | { kind: "over"; score: number };

export interface Skill {
  speed: number;
  react: number;
  caution: number;
  dash: number;
  greed: number;
}

export const rivalSkill = (storm: number): Skill => ({
  speed: Math.min(0.92, 0.72 + 0.05 * (storm - 1)),
  react: Math.max(0.3, 0.5 - 0.05 * (storm - 1)),
  caution: Math.max(0.55, 0.85 - 0.04 * (storm - 1)),
  dash: Math.min(0.9, 0.15 + 0.1 * (storm - 1)),
  greed: Math.min(1, 0.3 + 0.1 * (storm - 1)),
});

export function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const runner = (who: Who, x: number): Runner => ({ who, x, vx: 0, facing: 1, stun: 0, dash: 0, cool: 0, rod: false, sparks: 0, total: 0 });

export class Storm {
  phase: Phase = "ready";
  storm = 1;
  best = 0;
  lives = LIVES;
  score = 0;
  t = 0;
  clock = 0;
  me = runner("me", 35);
  rival = runner("rival", 65);
  bolts: Bolt[] = [];
  sparks: Spark[] = [];
  balls: Ball[] = [];
  hail: Hail[] = [];
  gust: Gust | null = null;
  rods: Rod[] = [];
  swelled = false;
  poured = false;
  wonLast = false;
  private nextBolt = 1;
  private nextGust = 6;
  private nextBall = 8;
  private nextHail = 10;
  private nextRod = 7;
  private ids = 0;
  private resultAt = 0;
  private events: Event[] = [];
  private brainAt = 0;
  private rivalInput: Input = { dir: 0, dash: false };
  readonly rnd: () => number;
  private brainRnd: () => number;

  constructor(
    seed = 1,
    private brain: (s: Storm, who: Who, skill: Skill, r: () => number) => Input = () => ({ dir: 0, dash: false }),
    private rivalOf: (storm: number) => Skill = rivalSkill,
  ) {
    this.rnd = rng(seed);
    this.brainRnd = rng(seed * 31 + 7);
  }

  get target() {
    return targetOf(this.storm);
  }

  get feature() {
    return featureOf(this.storm);
  }

  begin() {
    if (this.phase === "ready") this.startStorm();
  }

  private startStorm() {
    this.phase = "storm";
    this.t = 0;
    this.swelled = false;
    this.poured = false;
    this.bolts = [];
    this.sparks = [];
    this.balls = [];
    this.hail = [];
    this.gust = null;
    this.rods = [];
    for (const r of [this.me, this.rival]) {
      r.sparks = 0;
      r.stun = 0;
      r.dash = 0;
      r.cool = 0;
      r.rod = false;
      r.vx = 0;
    }
    this.me.x = 35;
    this.rival.x = 65;
    this.nextBolt = 0.8;
    this.nextGust = 5 + this.rnd() * 4;
    this.nextBall = 6 + this.rnd() * 4;
    this.nextHail = 8 + this.rnd() * 4;
    this.nextRod = 5 + this.rnd() * 4;
    const fresh = this.storm > this.best;
    this.best = Math.max(this.best, this.storm);
    this.events.push({ kind: "storm", storm: this.storm, fresh });
  }

  private spawnBolt() {
    const x = 8 + this.rnd() * (W - 16);
    const speed = Math.min(32, 15 + 2.4 * (this.storm - 1));
    this.bolts.push({ id: this.ids++, tips: [{ x, y: 0, ox: x, oy: 0, vx: (this.rnd() - 0.5) * speed * 0.5, vy: speed, life: 0.3 + this.rnd() * 0.3 }], segs: [], strike: 0, sx: 0 });
    this.events.push({ kind: "bolt" });
  }

  private stun(r: Runner, time: number, cause: "bolt" | "ball" | "hail") {
    if (r.stun > 0) return;
    r.stun = time;
    r.dash = 0;
    const drop = Math.min(2, r.sparks);
    r.sparks -= drop;
    for (let i = 0; i < drop; i++) this.sparks.push({ x: r.x, y: GROUND - 5, vx: (this.rnd() < 0.5 ? -1 : 1) * (10 + this.rnd() * 14), vy: -30, life: SPARK_LIFE, wait: 0.5 });
    this.events.push({ kind: "stun", who: r.who, cause, drop });
  }

  private strike(b: Bolt, tip: Tip) {
    b.strike = 0.35;
    b.sx = tip.x;
    for (const t of b.tips) b.segs.push([t.ox, t.oy, t.x, t.y]);
    let rod: Who | null = null;
    for (const r of [this.me, this.rival]) {
      if (r.rod && Math.abs(r.x - tip.x) < ROD_R && !rod) {
        rod = r.who;
        r.rod = false;
        r.sparks += 4;
        r.total += 4;
        b.sx = r.x;
      }
    }
    const shed = b.tips.filter((t) => t !== tip).slice(0, this.poured ? 7 : 5);
    for (const t of shed) this.sparks.push({ x: t.x, y: t.y, vx: t.vx * 0.2, vy: 0, life: SPARK_LIFE, wait: 0 });
    for (const r of [this.me, this.rival]) if (r.who !== rod && Math.abs(r.x - b.sx) < STRIKE_R) this.stun(r, STUN, "bolt");
    b.tips = [];
    this.events.push({ kind: "strike", x: b.sx, shed: shed.length, rod });
  }

  private stepBolts(dt: number) {
    const interval = Math.max(0.85, 2.5 - 0.17 * (this.storm - 1)) * (this.swelled ? 0.68 : 1);
    this.nextBolt -= dt;
    if (this.nextBolt <= 0) {
      this.spawnBolt();
      if ((this.storm >= 6 && this.rnd() < 0.5) || (this.poured && this.rnd() < 0.5)) this.spawnBolt();
      this.nextBolt = interval * (0.7 + this.rnd() * 0.6);
    }
    for (const b of this.bolts) {
      if (b.strike > 0) {
        b.strike -= dt;
        continue;
      }
      const grown: Tip[] = [];
      let hit: Tip | null = null;
      for (const tip of b.tips) {
        tip.x += tip.vx * dt;
        tip.y += tip.vy * dt;
        if (tip.x < 1 || tip.x > W - 1) tip.vx = -tip.vx;
        tip.x = Math.min(W - 1, Math.max(1, tip.x));
        tip.life -= dt;
        if (tip.y >= GROUND && !hit) hit = tip;
        if (tip.life <= 0 && !hit) {
          b.segs.push([tip.ox, tip.oy, tip.x, tip.y]);
          const n = b.tips.length + grown.length < 14 ? (this.rnd() < 0.45 ? 2 : 1) + (this.rnd() < 0.08 ? 1 : 0) : 1;
          const sp = Math.hypot(tip.vx, tip.vy);
          for (let i = 0; i < n; i++) {
            const a = Math.atan2(tip.vx, tip.vy) + (this.rnd() - 0.5) * 1.1;
            grown.push({ x: tip.x, y: tip.y, ox: tip.x, oy: tip.y, vx: Math.sin(a) * sp, vy: Math.max(sp * 0.45, Math.cos(a) * sp), life: 0.25 + this.rnd() * 0.3 });
          }
        } else grown.push(tip);
      }
      b.tips = grown;
      if (hit) this.strike(b, hit);
    }
    this.bolts = this.bolts.filter((b) => b.tips.length > 0 || b.strike > 0);
  }

  private stepHazards(dt: number) {
    if (this.storm >= 2) {
      this.nextGust -= dt;
      if (!this.gust && this.nextGust <= 0) {
        this.gust = { dir: this.rnd() < 0.5 ? -1 : 1, warn: 1, left: 3 };
        this.events.push({ kind: "gust", dir: this.gust.dir });
      }
      if (this.gust) {
        if (this.gust.warn > 0) this.gust.warn -= dt;
        else if ((this.gust.left -= dt) <= 0) {
          this.gust = null;
          this.nextGust = 7 + this.rnd() * 5;
        }
      }
    }
    if (this.storm >= 3) {
      this.nextBall -= dt;
      if (this.nextBall <= 0) {
        const dir = this.rnd() < 0.5 ? 1 : -1;
        this.balls.push({ x: dir === 1 ? -2 : W + 2, dir, warn: 0.9 });
        this.events.push({ kind: "ball", dir });
        this.nextBall = Math.max(5, 11 - (this.storm - 3)) * (0.7 + this.rnd() * 0.6);
      }
      for (const b of this.balls) {
        if (b.warn > 0) {
          b.warn -= dt;
          continue;
        }
        b.x += b.dir * Math.min(34, 22 + 1.5 * (this.storm - 3)) * dt;
        for (const r of [this.me, this.rival]) if (r.dash <= 0 && Math.abs(r.x - b.x) < 2.6) this.stun(r, STUN, "ball");
      }
      this.balls = this.balls.filter((b) => b.x > -4 && b.x < W + 4);
    }
    if (this.storm >= 4) {
      this.nextHail -= dt;
      if (this.nextHail <= 0) {
        const n = 4 + Math.floor(this.rnd() * 3);
        for (let i = 0; i < n; i++) this.hail.push({ x: 4 + this.rnd() * (W - 8), warn: 0.9 + i * 0.35 });
        this.events.push({ kind: "hail" });
        this.nextHail = 9 + this.rnd() * 5;
      }
      for (const h of this.hail) {
        h.warn -= dt;
        if (h.warn <= 0) for (const r of [this.me, this.rival]) if (Math.abs(r.x - h.x) < 2.8) this.stun(r, HAIL_STUN, "hail");
      }
      this.hail = this.hail.filter((h) => h.warn > 0);
    }
    if (this.storm >= 5) {
      this.nextRod -= dt;
      if (this.nextRod <= 0 && this.rods.length === 0) {
        const x = 10 + this.rnd() * (W - 20);
        this.rods.push({ x, life: 7 });
        this.events.push({ kind: "rod", x });
        this.nextRod = 12 + this.rnd() * 6;
      }
      for (const rod of this.rods) {
        rod.life -= dt;
        for (const r of [this.me, this.rival])
          if (rod.life > 0 && !r.rod && r.stun <= 0 && Math.abs(r.x - rod.x) < REACH) {
            r.rod = true;
            rod.life = 0;
            this.events.push({ kind: "rodPick", who: r.who });
          }
      }
      this.rods = this.rods.filter((r) => r.life > 0);
    }
  }

  private stepRunner(r: Runner, input: Input, speed: number, dt: number) {
    r.cool = Math.max(0, r.cool - dt);
    if (r.stun > 0) {
      r.stun = Math.max(0, r.stun - dt);
      r.vx = 0;
    } else {
      if (input.dash && r.cool <= 0 && r.dash <= 0) {
        r.dash = DASH_TIME;
        r.cool = DASH_COOLDOWN;
        if (input.dir) r.facing = input.dir;
        this.events.push({ kind: "dash", who: r.who });
      }
      if (input.dir) r.facing = input.dir;
      r.vx = r.dash > 0 ? r.facing * DASH_SPEED : input.dir * SPEED * speed;
      r.dash = Math.max(0, r.dash - dt);
    }
    const push = this.gust && this.gust.warn <= 0 ? this.gust.dir * 13 : 0;
    r.x = Math.min(W - 2, Math.max(2, r.x + (r.vx + (r.stun > 0 ? push * 0.4 : push)) * dt));
  }

  private stepSparks(dt: number) {
    const push = this.gust && this.gust.warn <= 0 ? this.gust.dir * 9 : 0;
    for (const s of this.sparks) {
      s.wait = Math.max(0, s.wait - dt);
      if (s.y < GROUND) {
        s.vy += 55 * dt;
        s.x += (s.vx + push) * dt;
        s.y = Math.min(GROUND, s.y + s.vy * dt);
        s.vx *= 0.98;
        if (s.x < 1 || s.x > W - 1) s.vx = -s.vx;
        s.x = Math.min(W - 1, Math.max(1, s.x));
      } else s.life -= dt;
      if (s.wait > 0) continue;
      for (const r of [this.me, this.rival]) {
        if (r.stun > 0 || s.life <= 0) continue;
        if (Math.abs(r.x - s.x) < REACH && s.y > GROUND - 8) {
          s.life = -1;
          r.sparks++;
          r.total++;
          if (r.who === "me") this.score++;
          this.events.push({ kind: "spark", who: r.who, x: s.x });
        }
      }
    }
    this.sparks = this.sparks.filter((s) => s.life > 0);
  }

  private end() {
    const mine = this.me.sparks;
    const theirs = this.rival.sparks;
    const won = mine > theirs;
    const bonus = won ? 5 * this.storm + 2 * (mine - theirs) : 0;
    this.score += bonus;
    this.wonLast = won;
    this.phase = "result";
    this.resultAt = this.clock;
    this.events.push({ kind: "end", won, mine, theirs, bonus });
    if (!won) {
      this.lives--;
      this.events.push({ kind: "life", lives: this.lives });
    }
  }

  step(input: Input, dt = STEP) {
    this.clock += dt;
    if (this.phase === "result") {
      if (this.clock - this.resultAt >= RESULT) {
        if (this.lives <= 0) {
          this.phase = "over";
          this.events.push({ kind: "over", score: this.score });
        } else {
          if (this.wonLast) this.storm++;
          this.startStorm();
        }
      }
      return;
    }
    if (this.phase !== "storm") return;
    this.t += dt;
    if (!this.swelled && this.t >= SWELL_AT) {
      this.swelled = true;
      this.events.push({ kind: "swell" });
    }
    if (!this.poured && this.t >= POUR_AT) {
      this.poured = true;
      this.events.push({ kind: "pour" });
    }
    const skill = this.rivalOf(this.storm);
    this.brainAt -= dt;
    if (this.brainAt <= 0) {
      this.rivalInput = this.brain(this, "rival", skill, this.brainRnd);
      this.brainAt = skill.react;
    }
    this.stepBolts(dt);
    this.stepHazards(dt);
    this.stepRunner(this.me, input, 1, dt);
    this.stepRunner(this.rival, this.rivalInput, skill.speed, dt);
    this.rivalInput = { dir: this.rivalInput.dir, dash: false };
    this.stepSparks(dt);
    if (this.me.sparks >= this.target || this.rival.sparks >= this.target || this.t >= STORM_CAP) this.end();
  }

  take() {
    const out = this.events;
    this.events = [];
    return out;
  }
}
