import { BEAT, type Section } from "./score";

export const WINDOWS = [0.13, 0.18, 0.24];
export const NEED = [0.5, 0.34, 0.2];
export const DECIDE = 0.1;
export const PERFECT = 0.06;

export const windowFor = (take: number) => WINDOWS[take] ?? BEAT / 2;
export const needFor = (claps: number, take: number) => (claps ? (take < NEED.length ? Math.max(1, Math.ceil(claps * NEED[take])) : 1) : 0);

export type Judgement = { kind: "hit"; beat: number; offset: number; perfect: boolean } | { kind: "miss" } | { kind: "rest" };

export type Event = { kind: "section"; index: number; take: number; at: number } | { kind: "end"; at: number };

export interface Segment {
  index: number;
  take: number;
  start: number;
}

export function createRhythm(sections: readonly Section[]) {
  const scoring = sections.map((s) => s.claps.length > 0);
  const clapSections = scoring.filter(Boolean).length;
  let now: Segment | null = null;
  let next: Segment | null = null;
  let done = false;
  let hits = new Set<number>();
  let passed = 0;
  let bloom = 0;
  let total = 0;
  let perfect = 0;
  let misses = 0;

  const end = (s: Segment) => s.start + sections[s.index].length;
  const need = () => (now ? needFor(sections[now.index].claps.length, now.take) : 0);

  const raise = () => {
    if (!now || !scoring[now.index]) return;
    const n = need();
    bloom = Math.max(bloom, Math.min(1, (passed + Math.min(1, hits.size / n)) / clapSections));
  };

  const decide = () => {
    if (!now || next || done) return;
    const ok = hits.size >= need();
    if (ok && scoring[now.index]) passed++;
    raise();
    next = ok ? (now.index + 1 < sections.length ? { index: now.index + 1, take: 0, start: end(now) } : null) : { index: now.index, take: now.take + 1, start: end(now) };
    if (ok && now.index + 1 >= sections.length) done = true;
  };

  return {
    start(at: number) {
      now = { index: 0, take: 0, start: at };
      next = null;
      done = false;
      hits = new Set();
    },
    restart(at: number) {
      if (!now) return;
      now = { ...now, start: at };
      next = null;
      done = false;
      hits = new Set();
    },
    skipTo(index: number, at: number) {
      passed = scoring.slice(0, index).filter(Boolean).length;
      bloom = Math.max(bloom, passed / clapSections);
      now = { index, take: 0, start: at };
      next = null;
      done = false;
      hits = new Set();
    },
    step(at: number): Event[] {
      const out: Event[] = [];
      while (now) {
        if (!next && !done && at >= end(now) - DECIDE) decide();
        if (at < end(now)) break;
        const finished = end(now);
        now = next;
        next = null;
        hits = new Set();
        if (!now) {
          out.push({ kind: "end", at: finished });
          break;
        }
        out.push({ kind: "section", index: now.index, take: now.take, at: now.start });
      }
      return out;
    },
    tap(at: number): Judgement {
      const seg = next || done ? null : now;
      if (!seg) return { kind: "rest" };
      const s = sections[seg.index];
      if (!s.claps.length) return { kind: "rest" };
      const w = windowFor(seg.take);
      let best = -1;
      let off = Infinity;
      s.claps.forEach((c, i) => {
        const d = at - (seg.start + c);
        if (!hits.has(i) && Math.abs(d) <= w && Math.abs(d) < Math.abs(off)) {
          best = i;
          off = d;
        }
      });
      if (best < 0) {
        misses++;
        return { kind: "miss" };
      }
      hits.add(best);
      total++;
      const exact = Math.abs(off) <= PERFECT;
      if (exact) perfect++;
      raise();
      return { kind: "hit", beat: best, offset: off, perfect: exact };
    },
    segments(): Segment[] {
      return [now, next].filter((s): s is Segment => !!s);
    },
    clapsOf(s: Segment) {
      return sections[s.index].claps.map((c) => s.start + c);
    },
    get section() {
      return now?.index ?? -1;
    },
    get take() {
      return now?.take ?? 0;
    },
    get hits() {
      return hits.size;
    },
    get need() {
      return need();
    },
    get bloom() {
      return bloom;
    },
    get total() {
      return total;
    },
    get perfect() {
      return perfect;
    },
    get misses() {
      return misses;
    },
    get playing() {
      return !!now;
    },
  };
}

export type Rhythm = ReturnType<typeof createRhythm>;
