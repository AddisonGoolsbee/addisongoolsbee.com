import type { Part } from "./audio";
import type { Rendered } from "./songs";

export interface Difficulty {
  parts: Part[];
  grid: Partial<Record<Part, number>>;
  gapBeats: number;
  laneGapBeats: number;
  absMinGap: number;
  absLaneGap: number;
  maxPerSecond: number;
  maxChord: number;
  lanes: number;
  fillGapBeats: number;
  absFillGap: number;
}

export const EASY: Difficulty = {
  parts: ["lead", "kick"],
  grid: { lead: 2, kick: 1 },
  gapBeats: 0.9,
  laneGapBeats: 1.8,
  absMinGap: 0.3,
  absLaneGap: 0.46,
  maxPerSecond: 3,
  maxChord: 1,
  lanes: 4,
  fillGapBeats: 2.0,
  absFillGap: 1.0,
};

export const NORMAL: Difficulty = {
  parts: ["lead", "kick", "snare"],
  grid: { lead: 2, kick: 2, snare: 2 },
  gapBeats: 0.45,
  laneGapBeats: 0.9,
  absMinGap: 0.16,
  absLaneGap: 0.26,
  maxPerSecond: 5.5,
  maxChord: 2,
  lanes: 4,
  fillGapBeats: 1.6,
  absFillGap: 0.8,
};

export const HARD: Difficulty = {
  parts: ["lead", "kick", "snare", "arp"],
  grid: { lead: 4, kick: 4, snare: 4, arp: 2 },
  gapBeats: 0.22,
  laneGapBeats: 0.45,
  absMinGap: 0.098,
  absLaneGap: 0.16,
  maxPerSecond: 8,
  maxChord: 2,
  lanes: 4,
  fillGapBeats: 1.2,
  absFillGap: 0.6,
};

export interface Note {
  id: number;
  t: number;
  lane: number;
  part: Part;
  midi?: number;
  filler?: boolean;
}

export interface Chart {
  notes: Note[];
  duration: number;
  secPerBeat: number;
}

const PART_PRIORITY: Part[] = ["lead", "kick", "snare", "arp", "bass"];
const EPS = 1e-3;

function lowerBound(arr: number[], x: number) {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] < x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function nearest(sorted: number[], t: number) {
  if (sorted.length === 0) return Infinity;
  const i = lowerBound(sorted, t);
  let best = Infinity;
  if (i < sorted.length) best = Math.min(best, sorted[i] - t);
  if (i > 0) best = Math.min(best, t - sorted[i - 1]);
  return Math.abs(best);
}

const countInWindow = (sorted: number[], lo: number, hi: number) => lowerBound(sorted, hi) - lowerBound(sorted, lo);

function insertSorted(sorted: number[], t: number) {
  sorted.splice(lowerBound(sorted, t), 0, t);
}

function laneThresholds(pitches: number[], lanes: number) {
  const sorted = [...pitches].sort((a, b) => a - b);
  const th: number[] = [];
  for (let i = 1; i < lanes; i++) th.push(sorted[Math.min(sorted.length - 1, Math.floor((sorted.length * i) / lanes))]);
  return th;
}

function laneForPitch(mid: number, thresholds: number[]) {
  let lane = 0;
  while (lane < thresholds.length && mid >= thresholds[lane]) lane++;
  return lane;
}

export function buildChart(rendered: Rendered, diff: Difficulty): Chart {
  const { secPerBeat, duration } = rendered;
  const minGap = Math.max(diff.gapBeats * secPerBeat, diff.absMinGap);
  const laneGap = Math.max(diff.laneGapBeats * secPerBeat, diff.absLaneGap);

  const byPart = new Map<Part, Rendered["events"]>();
  for (const part of diff.parts) byPart.set(part, []);

  const pitchesByPart = new Map<Part, number[]>();
  for (const e of rendered.events) {
    if (!Number.isFinite(e.midi)) continue;
    if (!pitchesByPart.has(e.part)) pitchesByPart.set(e.part, []);
    pitchesByPart.get(e.part)!.push(e.midi!);
  }
  const thresholdCache = new Map<Part, number[]>();
  const thresholdsFor = (part: Part) => {
    if (!thresholdCache.has(part)) {
      const ps = pitchesByPart.get(part);
      thresholdCache.set(part, laneThresholds(ps && ps.length ? ps : [60, 64, 67, 72], diff.lanes));
    }
    return thresholdCache.get(part)!;
  };

  for (const e of rendered.events) {
    const bucket = byPart.get(e.part);
    if (!bucket) continue;
    const div = diff.grid[e.part] ?? 2;
    const k = (e.t / secPerBeat) * div;
    if (Math.abs(k - Math.round(k)) > 0.02) continue;
    bucket.push(e);
  }

  const accepted: Note[] = [];
  const allTimes: number[] = [];
  const laneTimes: number[][] = Array.from({ length: diff.lanes }, () => []);
  const chordCount = new Map<number, number>();
  let drumToggle = 0;
  let bias = 0;

  for (const part of PART_PRIORITY.filter((p) => diff.parts.includes(p))) {
    for (const e of byPart.get(part) ?? []) {
      const t = e.t;
      const key = Math.round(t * 1000);
      const atSameTime = chordCount.get(key) ?? 0;
      if (atSameTime >= diff.maxChord) continue;
      if (atSameTime === 0 && nearest(allTimes, t) < minGap - EPS) continue;
      if (countInWindow(allTimes, t - 0.5, t + 0.5) >= diff.maxPerSecond) continue;

      let want: number;
      if (part === "kick") want = drumToggle % 2 === 0 ? 0 : 3;
      else if (part === "snare") want = drumToggle % 2 === 0 ? 1 : 2;
      else want = laneForPitch(e.midi!, thresholdsFor(part));

      let lane = -1;
      for (let d = 0; d < diff.lanes && lane < 0; d++) {
        const cands = d === 0 ? [want] : bias % 2 === 0 ? [want - d, want + d] : [want + d, want - d];
        for (const cand of cands) {
          if (cand < 0 || cand >= diff.lanes) continue;
          if (nearest(laneTimes[cand], t) < laneGap - EPS) continue;
          lane = cand;
          break;
        }
      }
      if (lane < 0) continue;
      if (lane !== want) bias++;

      accepted.push({ id: 0, t, lane, part, midi: e.midi });
      insertSorted(allTimes, t);
      insertSorted(laneTimes[lane], t);
      chordCount.set(key, atSameTime + 1);
      if (part === "kick" || part === "snare") drumToggle++;
    }
  }

  const fillGap = Math.max(diff.fillGapBeats * secPerBeat, diff.absFillGap);
  const pool = rendered.events.filter((e) => {
    if (e.part !== "bass" && e.part !== "arp") return false;
    const k = e.t / secPerBeat;
    return Math.abs(k - Math.round(k)) <= 0.02;
  });
  pool.sort((a, b) => a.t - b.t || (a.part === "bass" ? -1 : 1));

  for (const e of pool) {
    const t = e.t;
    if (nearest(allTimes, t) < fillGap) continue;
    const want = laneForPitch(e.midi!, thresholdsFor(e.part));
    let lane = -1;
    for (let d = 0; d < diff.lanes && lane < 0; d++) {
      for (const cand of d === 0 ? [want] : [want - d, want + d]) {
        if (cand < 0 || cand >= diff.lanes) continue;
        if (nearest(laneTimes[cand], t) < laneGap - EPS) continue;
        lane = cand;
        break;
      }
    }
    if (lane < 0) continue;
    accepted.push({ id: 0, t, lane, part: e.part, midi: e.midi, filler: true });
    insertSorted(allTimes, t);
    insertSorted(laneTimes[lane], t);
  }

  accepted.sort((a, b) => a.t - b.t || a.lane - b.lane);
  accepted.forEach((n, i) => (n.id = i));
  return { notes: accepted, duration, secPerBeat };
}

export interface Judge {
  id: "PERFECT" | "GREAT" | "GOOD" | "MISS";
  value: number;
  weight: number;
  life: number;
  window: number;
}

export const JUDGE: Record<Judge["id"], Judge> = {
  PERFECT: { id: "PERFECT", value: 300, weight: 1.0, life: 1.0, window: 0.045 },
  GREAT: { id: "GREAT", value: 200, weight: 0.72, life: 0.6, window: 0.09 },
  GOOD: { id: "GOOD", value: 100, weight: 0.36, life: 0.1, window: 0.14 },
  MISS: { id: "MISS", value: 0, weight: 0.0, life: -6.0, window: 0.19 },
};

export const MISS_WINDOW = JUDGE.MISS.window;

export function judgeFor(errorSeconds: number) {
  const e = Math.abs(errorSeconds);
  if (e <= JUDGE.PERFECT.window) return JUDGE.PERFECT;
  if (e <= JUDGE.GREAT.window) return JUDGE.GREAT;
  if (e <= JUDGE.GOOD.window) return JUDGE.GOOD;
  return JUDGE.MISS;
}

export const comboMultiplier = (combo: number) => 1 + Math.min(combo, 200) / 200;

export const noteValue = (judge: Judge, combo: number) => judge.value * comboMultiplier(combo);

export function perfectRun(notes: Note[]) {
  let raw = 0;
  for (let combo = 0; combo < notes.length; combo++) raw += noteValue(JUDGE.PERFECT, combo);
  return raw || 1;
}

export const GRADES = [
  { min: 100, letter: "SSS" },
  { min: 98, letter: "SS" },
  { min: 95, letter: "S" },
  { min: 90, letter: "A" },
  { min: 80, letter: "B" },
  { min: 70, letter: "C" },
  { min: 50, letter: "D" },
  { min: -1, letter: "F" },
];

export const gradeFor = (accuracyPercent: number) => GRADES.find((g) => accuracyPercent >= g.min)!.letter;
