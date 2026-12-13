export type Side = "left" | "right" | "up";
export type Phase = "ready" | "standoff" | "signal" | "won" | "hit" | "over";
export type Cause = "early" | "slow" | "wild" | "baited" | null;
export type Flare = "gold" | "red";
export type Decoy = { at: number; side: Side; kind: "feint" | "crow" | "twitch" };
export type Stage = { from: number; name: string; line: string };

export type FlinchEvent =
  | { kind: "standoff"; round: number }
  | { kind: "stage"; stage: Stage }
  | { kind: "decoy"; decoy: Decoy }
  | { kind: "signal"; flare: Flare; sides: Side[] }
  | { kind: "shot"; side: Side; ms: number }
  | { kind: "won"; points: number; ms: number | null; held: boolean }
  | { kind: "hit"; cause: Cause; side: Side | null; lives: number }
  | { kind: "life"; lives: number }
  | { kind: "over"; score: number };

export const SIDES: readonly Side[] = ["left", "right", "up"];
export const ANTICIPATION = 100;
export const RESULT = 1.25;
export const STUN = 1.6;
export const HOLD = 1100;
export const LIVES = 3;
export const MAX_LIVES = 5;
export const LIFE_EVERY = 8;
export const EXTRA = 110;

export const STAGES: readonly Stage[] = [
  { from: 1, name: "Draw", line: "Shoot the one under the gold flare" },
  { from: 4, name: "Feints", line: "Teal flares and twitches are bluffs" },
  { from: 8, name: "The ridge", line: "A third gun on the ridge: up" },
  { from: 12, name: "Two at once", line: "Two flares, two shots" },
  { from: 17, name: "Red flare", line: "Red means hold your fire" },
  { from: 22, name: "Three at once", line: "Everyone draws" },
];

export const stageOf = (round: number) => STAGES.reduce((s, st) => (round >= st.from ? st : s), STAGES[0]);

export const rivalFloor = (round: number) => Math.max(185, 250 - Math.max(0, round - 32) * 2);
export const rivalMs = (round: number, rnd: () => number) => Math.round(Math.max(rivalFloor(round), 640 * Math.pow(0.97, round - 1)) + (rnd() - 0.5) * 40);

export interface Duel {
  wait: number;
  flare: Flare;
  sides: Side[];
  decoys: Decoy[];
  rival: number;
}

export function plan(round: number, rnd: () => number): Duel {
  const pool: Side[] = round >= 8 ? ["left", "right", "up"] : ["left", "right"];
  const pick = () => pool[Math.floor(rnd() * pool.length)];
  const wait = 1.4 + rnd() * (round < 4 ? 2.2 : 3.2);
  let count = 1;
  if (round >= 22 && rnd() < 0.25) count = 3;
  else if (round >= 12 && rnd() < (round >= 17 ? 0.35 : 0.45)) count = 2;
  const sides = [...pool].sort(() => rnd() - 0.5).slice(0, count);
  const flare: Flare = round >= 17 && rnd() < 0.22 ? "red" : "gold";
  if (flare === "red") sides.splice(1);
  const nDecoys = round < 4 ? 0 : Math.min(3, 1 + Math.floor((round - 4) / 6) + (rnd() < 0.4 ? 1 : 0));
  const kinds: Decoy["kind"][] = ["feint", "twitch", "crow"];
  const decoys = Array.from({ length: nDecoys }, () => ({ at: 0.5 + rnd() * (wait - 0.8), side: pick(), kind: kinds[Math.floor(rnd() * kinds.length)] })).sort((a, b) => a.at - b.at);
  return { wait, flare, sides, decoys, rival: rivalMs(round, rnd) + (sides.length - 1) * EXTRA };
}

export class Flinch {
  phase: Phase = "ready";
  round = 0;
  wins = 0;
  streak = 0;
  score = 0;
  lives = LIVES;
  ms: number | null = null;
  cause: Cause = null;
  duel: Duel | null = null;
  shot: Side[] = [];
  culprit: Side | null = null;
  signalAt = 0;
  private start = 0;
  private resultAt = 0;
  private decoyIndex = 0;
  private shotPoints = 0;
  private events: FlinchEvent[] = [];

  constructor(private rnd: () => number = Math.random) {}

  get over() {
    return this.phase === "over";
  }

  get mult() {
    return 1 + Math.min(this.streak, 8) * 0.25;
  }

  get stage() {
    return stageOf(Math.max(1, this.round));
  }

  private standoff(now: number) {
    this.round++;
    this.phase = "standoff";
    this.ms = null;
    this.cause = null;
    this.culprit = null;
    this.shot = [];
    this.start = now;
    this.decoyIndex = 0;
    this.duel = plan(this.round, this.rnd);
    const stage = STAGES.find((s) => s.from === this.round);
    if (stage) this.events.push({ kind: "stage", stage });
    this.events.push({ kind: "standoff", round: this.round });
  }

  private win(now: number, held: boolean) {
    this.phase = "won";
    this.resultAt = now;
    this.wins++;
    this.streak++;
    const points = Math.round((held ? 300 : this.shotPoints) * this.mult);
    this.score += points;
    this.events.push({ kind: "won", points, ms: this.ms, held });
    if (this.wins % LIFE_EVERY === 0 && this.lives < MAX_LIVES) {
      this.lives++;
      this.events.push({ kind: "life", lives: this.lives });
    }
  }

  private hit(now: number, cause: Cause, side: Side | null) {
    this.phase = "hit";
    this.cause = cause;
    this.culprit = side;
    this.resultAt = now;
    this.streak = 0;
    this.lives--;
    this.events.push({ kind: "hit", cause, side, lives: this.lives });
  }

  advance(now: number) {
    const d = this.duel;
    if (this.phase === "standoff" && d) {
      const t = (now - this.start) / 1000;
      while (this.decoyIndex < d.decoys.length && d.decoys[this.decoyIndex].at <= t) this.events.push({ kind: "decoy", decoy: d.decoys[this.decoyIndex++] });
      if (t >= d.wait) {
        this.phase = "signal";
        this.signalAt = now;
        this.shotPoints = 0;
        this.events.push({ kind: "signal", flare: d.flare, sides: d.sides });
      }
    } else if (this.phase === "signal" && d) {
      const left = d.sides.find((s) => !this.shot.includes(s)) ?? null;
      if (d.flare === "red" && now - this.signalAt >= HOLD) this.win(now, true);
      else if (d.flare === "gold" && now - this.signalAt >= d.rival) this.hit(now, "slow", left);
    } else if (this.phase === "won" && (now - this.resultAt) / 1000 >= RESULT) {
      this.standoff(now);
    } else if (this.phase === "hit" && (now - this.resultAt) / 1000 >= STUN) {
      if (this.lives > 0) this.standoff(now);
      else {
        this.phase = "over";
        this.events.push({ kind: "over", score: this.score });
      }
    }
  }

  press(side: Side, time: number, now: number) {
    if (this.phase === "ready") return this.standoff(now);
    const d = this.duel;
    if (!d) return;
    if (this.phase === "standoff") return this.hit(now, "early", side);
    if (this.phase !== "signal") return;
    const ms = Math.round(time - this.signalAt);
    if (d.flare === "red") return this.hit(now, "baited", d.sides[0]);
    if (ms < ANTICIPATION) return this.hit(now, "early", side);
    if (!d.sides.includes(side) || this.shot.includes(side)) return this.hit(now, "wild", d.sides.find((s) => !this.shot.includes(s)) ?? side);
    this.shot.push(side);
    this.ms = ms;
    this.shotPoints += Math.max(60, 760 - ms);
    this.events.push({ kind: "shot", side, ms });
    if (this.shot.length === d.sides.length) this.win(now, false);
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
