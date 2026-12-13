export type Phase = "ready" | "show" | "input" | "good" | "over";
export type Cause = "wrong" | "late" | null;
export type EchoEvent =
  | { kind: "show"; side: number; step: number }
  | { kind: "turn" }
  | { kind: "echo"; side: number; step: number }
  | { kind: "good"; length: number }
  | { kind: "bell"; bells: number }
  | { kind: "hurt"; cause: Cause; lives: number }
  | { kind: "over"; cause: Cause; score: number };

export const START_LENGTH = 3;
export const PAUSE = 0.7;
export const GAP = 0.55;
export const LIVES = 3;
export const THIRD_BELL = 6;
export const FOURTH_BELL = 10;

export const stepFor = (length: number) => Math.max(0.2, 0.5 - (length - START_LENGTH) * 0.022);
export const patienceFor = (length: number) => Math.max(0.85, 1.8 - (length - START_LENGTH) * 0.06);
export const bellsFor = (length: number) => (length >= FOURTH_BELL ? 4 : length >= THIRD_BELL ? 3 : 2);

export function extend(seq: number[], rnd: () => number, bells = 2) {
  const last = seq[seq.length - 1];
  const run = seq.length >= 2 && last === seq[seq.length - 2];
  let side = Math.floor(rnd() * bells);
  if (run && side === last && rnd() < 0.75) side = (side + 1 + Math.floor(rnd() * (bells - 1))) % bells;
  if (bells > 2 && seq.length >= bells && !seq.slice(-bells * 2).includes(bells - 1)) side = bells - 1;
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
  lives = LIVES;
  private events: EchoEvent[] = [];

  constructor(private rnd: () => number = Math.random) {}

  get bells() {
    return bellsFor(this.seq.length);
  }

  private sing() {
    this.phase = "show";
    this.shown = 0;
    this.typed = 0;
  }

  private grow() {
    const before = this.bells;
    while (this.seq.length < START_LENGTH - 1) this.seq = extend(this.seq, this.rnd);
    this.seq = extend(this.seq, this.rnd, bellsFor(this.seq.length + 1));
    if (this.bells > before) this.events.push({ kind: "bell", bells: this.bells });
    this.sing();
    this.wait = this.bells > before ? PAUSE + 0.6 : PAUSE;
  }

  private fail(cause: Cause) {
    this.lives--;
    this.cause = cause;
    if (this.lives <= 0) {
      this.phase = "over";
      this.events.push({ kind: "over", cause, score: this.score });
      return;
    }
    this.events.push({ kind: "hurt", cause, lives: this.lives });
    this.sing();
    this.wait = PAUSE + 0.5;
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
    if (this.phase === "input") this.fail("late");
  }

  press(side: number) {
    if (this.phase === "ready") return this.grow();
    if (this.phase !== "input" || side >= this.bells) return;
    if (this.seq[this.typed] !== side) return this.fail("wrong");
    this.events.push({ kind: "echo", side, step: this.typed });
    this.typed++;
    this.wait = patienceFor(this.seq.length);
    if (this.typed === this.seq.length) {
      this.phase = "good";
      this.score = this.seq.length;
      this.cause = null;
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
