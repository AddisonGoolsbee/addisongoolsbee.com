export type Side = -1 | 0 | 1;
export type Phase = "ready" | "playing" | "over";
export type HewEvent = { kind: "chop"; side: Side; cut: Side; score: number } | { kind: "over"; cause: "branch" | "time"; score: number } | { kind: "level"; level: number };

export const START = 50;
export const GAIN = 4;
export const FULL = 100;
export const LEVEL = 25;
export const VISIBLE = 9;

export const drain = (score: number) => Math.min(40, 11 + score * 0.1);

export function nextBranch(prev: Side, rnd: () => number): Side {
  if (prev !== 0) return 0;
  if (rnd() * 4 <= 1) return 0;
  return rnd() > 0.5 ? 1 : -1;
}

export class Hew {
  phase: Phase = "ready";
  blocks: Side[] = [0, 0];
  side: Side = -1;
  score = 0;
  time = START;
  cause: "branch" | "time" | null = null;
  private events: HewEvent[] = [];

  constructor(private rnd: () => number = Math.random) {
    while (this.blocks.length < VISIBLE + 2) this.grow();
  }

  get level() {
    return Math.floor(this.score / LEVEL);
  }

  private grow() {
    this.blocks.push(nextBranch(this.blocks[this.blocks.length - 1], this.rnd));
  }

  private end(cause: "branch" | "time") {
    this.phase = "over";
    this.cause = cause;
    this.events.push({ kind: "over", cause, score: this.score });
  }

  chop(side: Side) {
    if (this.phase === "over" || side === 0) return;
    this.phase = "playing";
    this.side = side;
    if (this.blocks[0] === side) return this.end("branch");
    const cut = this.blocks.shift()!;
    this.grow();
    const level = this.level;
    this.score++;
    this.time = Math.min(FULL, this.time + GAIN);
    this.events.push({ kind: "chop", side, cut, score: this.score });
    if (this.level > level) this.events.push({ kind: "level", level: this.level });
    if (this.blocks[0] === side) this.end("branch");
  }

  advance(dt: number) {
    if (this.phase !== "playing") return;
    this.time -= drain(this.score) * dt;
    if (this.time <= 0) {
      this.time = 0;
      this.end("time");
    }
  }

  take() {
    const out = this.events;
    this.events = [];
    return out;
  }
}
