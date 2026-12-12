export type Phase = "ready" | "standoff" | "signal" | "won" | "lost";
export type Cause = "early" | "slow" | "flinched" | null;
export type FlinchEvent =
  | { kind: "standoff"; round: number }
  | { kind: "decoy" }
  | { kind: "signal" }
  | { kind: "won"; ms: number | null; rival: number; cause: Cause }
  | { kind: "lost"; ms: number | null; rival: number; cause: Cause };

export const RESULT = 1.7;
export const ANTICIPATION = 100;

export const rivalMs = (round: number, rnd: () => number) => Math.round(Math.max(172, 560 * Math.pow(0.86, round - 1)) + (rnd() - 0.5) * 50);

export class Flinch {
  phase: Phase = "ready";
  round = 0;
  wins = 0;
  ms: number | null = null;
  rival = 0;
  cause: Cause = null;
  signalAt = 0;
  decoys: number[] = [];
  flinchAt = Infinity;
  private start = 0;
  private wait = 0;
  private resultAt = 0;
  private events: FlinchEvent[] = [];

  constructor(private rnd: () => number = Math.random) {}

  private standoff(now: number) {
    this.round++;
    this.phase = "standoff";
    this.ms = null;
    this.cause = null;
    this.start = now;
    this.wait = 1.6 + this.rnd() * 3.2;
    this.rival = rivalMs(this.round, this.rnd);
    const decoys = this.round < 3 ? 0 : Math.min(3, Math.floor((this.round - 1) / 2));
    this.decoys = Array.from({ length: decoys }, () => 0.6 + this.rnd() * (this.wait - 0.9)).sort((a, b) => a - b);
    this.flinchAt = this.round >= 5 && this.rnd() < 0.16 ? this.wait * (0.45 + this.rnd() * 0.35) : Infinity;
    this.events.push({ kind: "standoff", round: this.round });
  }

  private finish(won: boolean, now: number, cause: Cause) {
    this.phase = won ? "won" : "lost";
    this.cause = cause;
    this.resultAt = now;
    if (won) this.wins++;
    this.events.push({ kind: this.phase as "won", ms: this.ms, rival: this.rival, cause });
  }

  get over() {
    return this.phase === "lost";
  }

  advance(now: number) {
    const t = (now - this.start) / 1000;
    if (this.phase === "standoff") {
      while (this.decoys.length && this.decoys[0] <= t) {
        this.decoys.shift();
        this.events.push({ kind: "decoy" });
      }
      if (t >= this.flinchAt) return this.finish(true, now, "flinched");
      if (t >= this.wait) {
        this.phase = "signal";
        this.signalAt = now;
        this.events.push({ kind: "signal" });
      }
    } else if (this.phase === "signal" && now - this.signalAt >= this.rival) {
      this.finish(false, now, "slow");
    } else if (this.phase === "won" && (now - this.resultAt) / 1000 >= RESULT) {
      this.standoff(now);
    }
  }

  press(time: number, now: number) {
    if (this.phase === "ready") return this.standoff(now);
    if (this.phase === "standoff") return this.finish(false, now, "early");
    if (this.phase !== "signal") return;
    const ms = Math.round(time - this.signalAt);
    if (ms < ANTICIPATION) return this.finish(false, now, "early");
    this.ms = ms;
    this.finish(ms < this.rival, now, ms < this.rival ? null : "slow");
  }

  shift(ms: number) {
    this.start += ms;
    this.signalAt += ms;
    this.resultAt += ms;
  }

  take() {
    const out = this.events;
    this.events = [];
    return out;
  }
}
