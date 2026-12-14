export type Dir = 0 | 1 | 2 | 3;
export type Cell = readonly [number, number];
export type Phase = "ready" | "play" | "stun" | "wait" | "over";
export type SnakeEvent =
  | { kind: "eat"; gold: boolean; points: number; at: Cell; streak: number }
  | { kind: "level"; level: number }
  | { kind: "crash"; lives: number; at: Cell }
  | { kind: "over"; score: number }
  | { kind: "gold"; at: Cell }
  | { kind: "rock"; at: Cell };

export const DX = [0, 1, 0, -1] as const;
export const DY = [-1, 0, 1, 0] as const;
export const W = 24;
export const H = 18;
export const LIVES = 3;
export const STUN = 0.9;
export const PER_LEVEL = 5;
export const STAGE = 30;
export const GOLD_LIFE = 6;
export const GOLD_GROW = 3;
export const FRESH = 4;

export const stepFor = (level: number) => Math.max(0.07, 0.16 - level * 0.007);
export const fruitValue = (level: number, age: number) => 10 + level * 5 + Math.max(0, Math.round(10 * (1 - age / 4)));
export const streakBonus = (streak: number) => Math.min(4, Math.max(0, streak - 1)) * 5;
export const goldValue = (level: number) => 50 + level * 15;
export const rocksFor = (level: number) => (level < 1 ? 0 : level < 3 ? level : 2 + (level - 2) * 2);
export const opposite = (d: Dir) => ((d + 2) % 4) as Dir;
const key = (x: number, y: number) => y * W + x;

export class Snake {
  phase: Phase = "ready";
  body: Cell[] = [];
  prev: Cell[] = [];
  dir: Dir = 1;
  queue: Dir[] = [];
  fruit: Cell = [0, 0];
  gold: Cell | null = null;
  goldLeft = 0;
  rocks: Cell[] = [];
  lives = LIVES;
  score = 0;
  eaten = 0;
  level = 0;
  time = 0;
  acc = 0;
  stun = 0;
  age = 0;
  steps = 0;
  streak = 0;
  pending: Dir | null = null;
  private grow = 0;
  private nextGold: number;
  private events: SnakeEvent[] = [];

  constructor(private rnd: () => number = Math.random) {
    const y = Math.floor(H / 2);
    for (let i = 0; i < 4; i++) this.body.push([7 - i, y]);
    this.prev = this.body.slice();
    this.fruit = [15, y];
    this.nextGold = 18 + this.rnd() * 8;
  }

  get head() {
    return this.body[0];
  }

  get step() {
    return stepFor(this.level);
  }

  blocked(x: number, y: number, tailMoves = true) {
    if (x < 0 || y < 0 || x >= W || y >= H) return true;
    if (this.rocks.some(([rx, ry]) => rx === x && ry === y)) return true;
    const n = tailMoves && this.grow === 0 ? this.body.length - 1 : this.body.length;
    for (let i = 0; i < n; i++) if (this.body[i][0] === x && this.body[i][1] === y) return true;
    return false;
  }

  private free(near: number): Cell | null {
    const taken = new Set<number>();
    for (const [x, y] of this.body) taken.add(key(x, y));
    for (const [x, y] of this.rocks) taken.add(key(x, y));
    taken.add(key(...this.fruit));
    if (this.gold) taken.add(key(...this.gold));
    const [hx, hy] = this.head;
    const open: Cell[] = [];
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) if (!taken.has(key(x, y)) && Math.abs(x - hx) + Math.abs(y - hy) > near) open.push([x, y]);
    return open.length ? open[Math.floor(this.rnd() * open.length)] : null;
  }

  private rockSafe(c: Cell) {
    const [x, y] = c;
    if (x === 0 || y === 0 || x === W - 1 || y === H - 1) return false;
    const [hx, hy] = this.head;
    for (let k = 1; k <= 4; k++) if (hx + DX[this.dir] * k === x && hy + DY[this.dir] * k === y) return false;
    return true;
  }

  private placeRocks() {
    let tries = 0;
    while (this.rocks.length < rocksFor(this.level) && tries++ < 200) {
      const c = this.free(4);
      if (!c) return;
      if (!this.rockSafe(c)) continue;
      this.rocks.push(c);
      this.events.push({ kind: "rock", at: c });
    }
  }

  private setLevel() {
    const level = Math.max(Math.floor(this.eaten / PER_LEVEL), Math.floor(this.time / STAGE));
    if (level <= this.level) return;
    this.level = level;
    this.events.push({ kind: "level", level });
    this.placeRocks();
  }

  turn(d: Dir) {
    if (this.phase === "over") return;
    if (this.phase === "stun") {
      this.pending = d;
      return;
    }
    const neck = this.body[1];
    const back = (DX[d] === neck[0] - this.head[0] && DY[d] === neck[1] - this.head[1]);
    if (this.phase === "ready" || this.phase === "wait") {
      if (back) return;
      this.dir = d;
      this.queue = [];
      this.acc = 0;
      this.phase = "play";
      return;
    }
    const last = this.queue.length ? this.queue[this.queue.length - 1] : this.dir;
    if (d === last || d === opposite(last) || this.queue.length >= 2) return;
    this.queue.push(d);
  }

  advance(dt: number) {
    if (this.phase === "ready" || this.phase === "over" || this.phase === "wait") return;
    this.time += dt;
    if (this.phase === "stun") {
      this.stun -= dt;
      if (this.stun > 0) return;
      this.phase = "wait";
      const d = this.pending;
      this.pending = null;
      if (d !== null) this.turn(d);
      return;
    }
    this.age += dt;
    if (this.gold) {
      this.goldLeft -= dt;
      if (this.goldLeft <= 0) this.gold = null;
    } else if (this.time >= this.nextGold) {
      this.gold = this.free(3);
      this.goldLeft = GOLD_LIFE;
      this.nextGold = this.time + GOLD_LIFE + 14 + this.rnd() * 10;
      if (this.gold) this.events.push({ kind: "gold", at: this.gold });
    }
    this.setLevel();
    this.acc += dt;
    while (this.phase === "play" && this.acc >= this.step) {
      this.acc -= this.step;
      this.move();
    }
  }

  private move() {
    if (this.queue.length) this.dir = this.queue.shift()!;
    const [hx, hy] = this.head;
    const nx = hx + DX[this.dir];
    const ny = hy + DY[this.dir];
    if (this.blocked(nx, ny)) return this.crash();
    this.prev = this.body.slice();
    this.body.unshift([nx, ny]);
    this.steps++;
    if (nx === this.fruit[0] && ny === this.fruit[1]) {
      this.streak = this.age < FRESH ? this.streak + 1 : 1;
      const points = fruitValue(this.level, this.age) + streakBonus(this.streak);
      this.score += points;
      this.eaten++;
      this.grow += 1;
      this.events.push({ kind: "eat", gold: false, points, at: [nx, ny], streak: this.streak });
      this.fruit = this.free(2) ?? this.fruit;
      this.age = 0;
      this.setLevel();
    } else if (this.gold && nx === this.gold[0] && ny === this.gold[1]) {
      const points = goldValue(this.level);
      this.score += points;
      this.grow += GOLD_GROW;
      this.events.push({ kind: "eat", gold: true, points, at: [nx, ny], streak: this.streak });
      this.gold = null;
    }
    if (this.grow > 0) this.grow--;
    else this.body.pop();
  }

  private crash() {
    this.lives--;
    this.streak = 0;
    this.pending = null;
    this.queue = [];
    this.acc = 0;
    this.prev = this.body.slice();
    this.events.push({ kind: "crash", lives: this.lives, at: this.head });
    if (this.lives <= 0) {
      this.phase = "over";
      this.events.push({ kind: "over", score: this.score });
      return;
    }
    this.phase = "stun";
    this.stun = STUN;
  }

  take() {
    const out = this.events;
    this.events = [];
    return out;
  }
}
