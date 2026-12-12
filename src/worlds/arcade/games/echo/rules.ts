export type Phase = "ready" | "show" | "input" | "good" | "over";
export type Cause = "wrong" | "late" | null;
export type EchoEvent =
  | { kind: "show"; side: number; step: number }
  | { kind: "turn" }
  | { kind: "echo"; side: number; step: number }
  | { kind: "good"; length: number }
  | { kind: "over"; cause: Cause; score: number };

export const START_LENGTH = 3;
export const PAUSE = 0.7;
export const GAP = 0.55;

export const stepFor = (length: number) => Math.max(0.2, 0.5 - (length - START_LENGTH) * 0.022);
export const patienceFor = (length: number) => Math.max(0.85, 1.8 - (length - START_LENGTH) * 0.06);

export function extend(seq: number[], rnd: () => number) {
  const run = seq.length >= 2 && seq[seq.length - 1] === seq[seq.length - 2];
  const side = run && rnd() < 0.75 ? 1 - seq[seq.length - 1] : rnd() < 0.5 ? 0 : 1;
  return [...seq, side];
}

export class Echo {
  phase: Phase = "ready";
  seq: number[] = [];
  shown = 0;
  typed = 0;
  cause: Cause = null;
  wait = 0;
  score = 0;
  private events: EchoEvent[] = [];

  constructor(private rnd: () => number = Math.random) {}

  private grow() {
    while (this.seq.length < START_LENGTH - 1) this.seq = extend(this.seq, this.rnd);
    this.seq = extend(this.seq, this.rnd);
    this.phase = "show";
    this.shown = 0;
    this.typed = 0;
    this.wait = PAUSE;
  }

  private end(cause: Cause) {
    this.phase = "over";
    this.cause = cause;
    this.events.push({ kind: "over", cause, score: this.score });
  }

  advance(dt: number) {
    if (this.phase === "ready" || this.phase === "over") return;
    this.wait -= dt;
    if (this.wait > 0) return;
    if (this.phase === "good") return this.grow();
    if (this.phase === "show") {
      if (this.shown < this.seq.length) {
        this.events.push({ kind: "show", side: this.seq[this.shown], step: this.shown });
        this.shown++;
        this.wait = stepFor(this.seq.length);
      } else {
        this.phase = "input";
        this.wait = patienceFor(this.seq.length) + stepFor(this.seq.length);
        this.events.push({ kind: "turn" });
      }
      return;
    }
    if (this.phase === "input") this.end("late");
  }

  press(side: number) {
    if (this.phase === "ready") return this.grow();
    if (this.phase !== "input") return;
    if (this.seq[this.typed] !== side) return this.end("wrong");
    this.events.push({ kind: "echo", side, step: this.typed });
    this.typed++;
    this.wait = patienceFor(this.seq.length);
    if (this.typed === this.seq.length) {
      this.phase = "good";
      this.score = this.seq.length;
      this.wait = GAP;
      this.events.push({ kind: "good", length: this.seq.length });
    }
  }

  take() {
    const out = this.events;
    this.events = [];
    return out;
  }
}
