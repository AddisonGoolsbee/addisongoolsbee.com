export const INTERVAL = 0.5;
export const TOTAL = 20;
export const WARMUP = 4;
export const LIMIT = 200;

export class Sync {
  taps: number[] = [];
  scheduled = 0;

  constructor(public start: number) {}

  schedule(now: number, tick: (time: number, accent: boolean) => void) {
    while (this.scheduled < TOTAL && this.start + this.scheduled * INTERVAL < now + 0.3) {
      tick(Math.max(this.start + this.scheduled * INTERVAL, now + 0.01), this.scheduled % 4 === 0);
      this.scheduled++;
    }
  }

  beat(heard: number) {
    return (heard - this.start) / INTERVAL;
  }

  tap(heard: number) {
    const rel = heard - this.start;
    const idx = Math.round(rel / INTERVAL);
    if (idx < 0 || idx >= TOTAL) return false;
    const error = rel - idx * INTERVAL;
    if (Math.abs(error) > INTERVAL * 0.5) return false;
    if (idx >= WARMUP) this.taps.push(error);
    return true;
  }

  done(heard: number) {
    return heard - this.start > (TOTAL - 1) * INTERVAL + 0.6;
  }

  suggestion() {
    if (this.taps.length < 5) return null;
    const sorted = [...this.taps].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    return Math.max(-LIMIT, Math.min(LIMIT, Math.round(-median * 1000)));
  }
}
