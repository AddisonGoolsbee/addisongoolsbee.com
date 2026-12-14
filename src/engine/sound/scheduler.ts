export interface Rule {
  gap?: number;
  max?: number;
  priority?: number;
  renew?: boolean;
}

export interface Voice {
  id: string;
  end: number;
  priority: number;
  stop: () => void;
}

export const CAP = 10;
const GAP = 0.03;
const MAX = 3;

export class Scheduler {
  private voices: Voice[] = [];
  private last = new Map<string, number>();

  constructor(readonly cap = CAP) {}

  active(now: number) {
    this.voices = this.voices.filter((v) => v.end > now);
    return this.voices.length;
  }

  admit(id: string, now: number, dur: number, rule: Rule = {}, stop: () => void = () => {}): Voice | null {
    this.active(now);
    const prev = this.last.get(id);
    if (prev !== undefined && now - prev < (rule.gap ?? GAP)) return null;
    const same = this.voices.filter((v) => v.id === id);
    if (same.length >= (rule.max ?? MAX)) {
      if (!rule.renew) return null;
      this.voices.splice(this.voices.indexOf(same[0]), 1);
      same[0].stop();
    }
    const priority = rule.priority ?? 0;
    if (this.voices.length >= this.cap) {
      const victim = this.voices.reduce<Voice | null>((a, v) => (v.priority < priority && (!a || v.priority < a.priority || (v.priority === a.priority && v.end < a.end)) ? v : a), null);
      if (!victim) return null;
      this.voices.splice(this.voices.indexOf(victim), 1);
      victim.stop();
    }
    const voice: Voice = { id, end: now + dur, priority, stop };
    this.voices.push(voice);
    this.last.set(id, now);
    return voice;
  }
}
