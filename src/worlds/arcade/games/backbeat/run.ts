import { gradeFor, JUDGE, MISS_WINDOW, noteValue, perfectRun, judgeFor, type Chart, type Judge, type Note } from "../../../../vendor/pulsegrid/chart";

export const LIFE_MAX = 100;
export const FAIL_TAIL = 1.6;
export const STRAY_LIFE = 5;
export const STRAY_COST = 150;

export interface PlayNote extends Note {
  state: "idle" | "done";
  judge: Judge | null;
}

export type Judged = { note: PlayNote; judge: Judge; error: number };

export class Run {
  notes: PlayNote[];
  raw = 0;
  combo = 0;
  maxCombo = 0;
  life = LIFE_MAX;
  counts = { PERFECT: 0, GREAT: 0, GOOD: 0, MISS: 0 };
  strays = 0;
  state: "playing" | "finished" | "failed" = "playing";
  private max: number;

  constructor(public chart: Chart) {
    this.notes = chart.notes.map((n) => ({ ...n, state: "idle", judge: null }));
    this.max = perfectRun(chart.notes);
  }

  get score() {
    return Math.max(0, Math.round((this.raw / this.max) * 1000000));
  }

  get accuracy() {
    const total = this.notes.length;
    const weighted = this.counts.PERFECT * JUDGE.PERFECT.weight + this.counts.GREAT * JUDGE.GREAT.weight + this.counts.GOOD * JUDGE.GOOD.weight;
    return total > 0 ? (weighted / (total + this.strays)) * 100 : 0;
  }

  get grade() {
    return gradeFor(this.accuracy);
  }

  private miss(note: PlayNote): Judged {
    this.counts.MISS++;
    this.combo = 0;
    this.life = Math.max(0, this.life + JUDGE.MISS.life);
    note.judge = JUDGE.MISS;
    note.state = "done";
    return { note, judge: JUDGE.MISS, error: 0 };
  }

  private stray(): "stray" {
    this.strays++;
    this.combo = 0;
    this.raw = Math.max(0, this.raw - STRAY_COST);
    this.life = Math.max(0, this.life - STRAY_LIFE);
    return "stray";
  }

  press(lane: number, at: number): Judged | "stray" | null {
    if (this.state !== "playing") return null;
    let best: PlayNote | null = null;
    let bestErr = Infinity;
    for (const n of this.notes) {
      if (n.lane !== lane || n.state !== "idle") continue;
      if (n.t > at + MISS_WINDOW) break;
      const err = at - n.t;
      if (Math.abs(err) > MISS_WINDOW) continue;
      if (Math.abs(err) < Math.abs(bestErr)) {
        best = n;
        bestErr = err;
      }
    }
    if (!best) return this.stray();
    const judge = judgeFor(bestErr);
    if (judge === JUDGE.MISS) return this.miss(best);
    this.counts[judge.id]++;
    this.raw += noteValue(judge, this.combo);
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.life = Math.min(LIFE_MAX, this.life + judge.life);
    best.judge = judge;
    best.state = "done";
    return { note: best, judge, error: bestErr };
  }

  update(t: number) {
    const missed: Judged[] = [];
    if (this.state !== "playing") return missed;
    for (const n of this.notes) {
      if (n.t - t > MISS_WINDOW) break;
      if (n.state === "idle" && t > n.t + MISS_WINDOW) missed.push(this.miss(n));
    }
    if (this.life <= 0) this.state = "failed";
    else if (t > this.chart.duration + FAIL_TAIL) this.state = "finished";
    return missed;
  }

  due(t: number, window = 0.06) {
    const lanes: number[] = [];
    for (const n of this.notes) {
      if (n.t - t > window) break;
      if (n.state === "idle" && Math.abs(n.t - t) <= window && !lanes.includes(n.lane)) lanes.push(n.lane);
    }
    return lanes;
  }
}
