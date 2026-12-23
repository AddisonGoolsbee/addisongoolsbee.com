export type SizeId = "small" | "medium" | "large" | "daily";
export type Phase = "ready" | "play" | "over" | "won";

export interface Size {
  id: SizeId;
  label: string;
  w: number;
  h: number;
  mines: number;
}

export const SIZES: readonly Size[] = [
  { id: "small", label: "Small", w: 9, h: 9, mines: 10 },
  { id: "medium", label: "Medium", w: 16, h: 12, mines: 32 },
  { id: "large", label: "Large", w: 24, h: 16, mines: 72 },
];

export const DAILY: Size = { id: "daily", label: "Today", w: 16, h: 12, mines: 30 };
export const BOARDS: readonly Size[] = [...SIZES, DAILY];

export const sizeOf = (id: SizeId) => BOARDS.find((s) => s.id === id)!;

export const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function seeded(text: string) {
  let a = 2166136261;
  for (let i = 0; i < text.length; i++) a = Math.imul(a ^ text.charCodeAt(i), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const LIVES = 3;
export const PENALTY = 10;

export const HIDDEN = 0;
export const OPEN = 1;
export const FLAG = 2;
export const BLOWN = 3;

export type FieldEvent =
  | { kind: "open"; cells: number[]; from: number }
  | { kind: "flag"; cell: number; on: boolean }
  | { kind: "hurt"; cell: number; lives: number }
  | { kind: "wrong"; cell: number }
  | { kind: "over" }
  | { kind: "won"; score: number };

export class Field {
  readonly w: number;
  readonly h: number;
  readonly mines: number;
  readonly mine: Uint8Array;
  readonly state: Uint8Array;
  readonly count: Uint8Array;
  phase: Phase = "ready";
  start: number | null = null;
  lives = LIVES;
  time = 0;
  penalty = 0;
  private opened = 0;
  private events: FieldEvent[] = [];

  constructor(
    readonly size: Size,
    private rnd: () => number = Math.random,
  ) {
    this.w = size.w;
    this.h = size.h;
    this.mines = size.mines;
    const n = size.w * size.h;
    this.mine = new Uint8Array(n);
    this.state = new Uint8Array(n);
    this.count = new Uint8Array(n);
  }

  static daily(day: string) {
    const f = new Field(DAILY, seeded(`minesweeper:${day}`));
    f.layAll();
    return f;
  }

  private layAll() {
    for (let k = 0; k < this.mines; k++) {
      let i: number;
      do i = Math.floor(this.rnd() * this.mine.length);
      while (this.mine[i]);
      this.mine[i] = 1;
    }
    this.countAll();
    let bestSize = 0;
    const seen = new Uint8Array(this.mine.length);
    for (let i = 0; i < this.mine.length; i++) {
      if (seen[i] || this.mine[i] || this.count[i]) continue;
      let size = 0;
      const stack = [i];
      seen[i] = 1;
      while (stack.length) {
        const j = stack.pop()!;
        size++;
        if (this.count[j]) continue;
        for (const k of this.neighbours(j)) {
          if (seen[k] || this.mine[k]) continue;
          seen[k] = 1;
          stack.push(k);
        }
      }
      if (size > bestSize) {
        bestSize = size;
        this.start = i;
      }
    }
  }

  private countAll() {
    for (let i = 0; i < this.mine.length; i++) this.count[i] = this.neighbours(i).reduce((a, j) => a + this.mine[j], 0);
  }

  get score() {
    return Math.max(1, Math.round(this.time + this.penalty));
  }

  get inProgress() {
    return this.phase === "play";
  }

  get flags() {
    let f = 0;
    for (const s of this.state) if (s === FLAG || s === BLOWN) f++;
    return f;
  }

  neighbours(i: number) {
    const x = i % this.w;
    const y = (i - x) / this.w;
    const out: number[] = [];
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < this.w && ny < this.h) out.push(ny * this.w + nx);
      }
    return out;
  }

  private lay(safe: number) {
    const keep = new Set([safe, ...this.neighbours(safe)]);
    const pool: number[] = [];
    for (let i = 0; i < this.mine.length; i++) if (!keep.has(i)) pool.push(i);
    for (let k = 0; k < this.mines; k++) {
      const j = k + Math.floor(this.rnd() * (pool.length - k));
      [pool[k], pool[j]] = [pool[j], pool[k]];
      this.mine[pool[k]] = 1;
    }
    this.countAll();
    this.phase = "play";
  }

  advance(dt: number) {
    if (this.phase === "play") this.time += dt;
  }

  private blow(i: number) {
    this.state[i] = BLOWN;
    this.lives--;
    this.penalty += PENALTY;
    this.events.push({ kind: "hurt", cell: i, lives: this.lives });
    if (this.lives <= 0) {
      this.phase = "over";
      this.events.push({ kind: "over" });
    }
  }

  private flood(from: number[]) {
    const cells: number[] = [];
    const stack = [...from];
    while (stack.length) {
      const i = stack.pop()!;
      if (this.state[i] !== HIDDEN || this.mine[i]) continue;
      this.state[i] = OPEN;
      this.opened++;
      cells.push(i);
      if (this.count[i] === 0) for (const j of this.neighbours(i)) if (this.state[j] === HIDDEN) stack.push(j);
    }
    return cells;
  }

  private open(targets: number[], from: number) {
    const safe = targets.filter((i) => !this.mine[i]);
    const cells = this.flood(safe);
    if (cells.length) this.events.push({ kind: "open", cells, from });
    for (const i of targets) if (this.mine[i] && this.phase === "play") this.blow(i);
    if (this.phase === "play" && this.opened === this.mine.length - this.mines) {
      this.phase = "won";
      for (let i = 0; i < this.mine.length; i++) if (this.mine[i] && this.state[i] === HIDDEN) this.state[i] = FLAG;
      this.events.push({ kind: "won", score: this.score });
    }
  }

  reveal(i: number) {
    if (this.phase === "ready" && this.start !== null) this.phase = "play";
    else if (this.phase === "ready") this.lay(i);
    if (this.phase !== "play" || this.state[i] !== HIDDEN) return;
    this.open([i], i);
  }

  chord(i: number) {
    if (this.phase !== "play" || this.state[i] !== OPEN || this.count[i] === 0) return;
    const around = this.neighbours(i);
    const marked = around.filter((j) => this.state[j] === FLAG || this.state[j] === BLOWN).length;
    const hidden = around.filter((j) => this.state[j] === HIDDEN);
    if (!hidden.length) return;
    if (marked !== this.count[i]) {
      this.events.push({ kind: "wrong", cell: i });
      return;
    }
    this.open(hidden, i);
  }

  act(i: number) {
    if (this.state[i] === OPEN) this.chord(i);
    else this.reveal(i);
  }

  flag(i: number) {
    if (this.phase !== "play" && this.phase !== "ready") return;
    const s = this.state[i];
    if (s !== HIDDEN && s !== FLAG) return;
    this.state[i] = s === FLAG ? HIDDEN : FLAG;
    this.events.push({ kind: "flag", cell: i, on: s === HIDDEN });
  }

  view(i: number) {
    const s = this.state[i];
    if (s === HIDDEN) return "#";
    if (s === FLAG) return "F";
    if (s === BLOWN) return "*";
    return String(this.count[i]);
  }

  board() {
    const rows: string[] = [];
    for (let y = 0; y < this.h; y++) {
      let r = "";
      for (let x = 0; x < this.w; x++) r += this.view(y * this.w + x);
      rows.push(r);
    }
    return rows.join("/");
  }

  take() {
    const out = this.events;
    this.events = [];
    return out;
  }
}
