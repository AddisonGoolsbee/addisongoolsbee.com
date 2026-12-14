export const RECORD = 19.5;
export const KEEP = 19;
export const HOLD_MS = 3000;
export const WINDOW_MS = 1000;
export const MIN_SPAN_MS = 100;
export const FULL_MS = 750;
export const SETTLE_MS = 120;

export function recent(ms = WINDOW_MS) {
  const hits: number[] = [];
  const drop = (t: number) => {
    while (hits.length && hits[0] <= t - ms) hits.shift();
  };
  const span = () => (hits.length > 1 ? hits[hits.length - 1] - hits[0] : 0);
  return {
    hit(t: number) {
      hits.push(t);
      drop(t);
    },
    rate(t: number) {
      drop(t);
      const s = span();
      if (s < MIN_SPAN_MS) return 0;
      const intervals = hits.length - 1;
      return (intervals * 1000) / Math.max(s, t - hits[0] - s / intervals);
    },
    span(t: number) {
      drop(t);
      return span();
    },
  };
}

export function stretch(ms = HOLD_MS) {
  const hits: number[] = [];
  const drop = (t: number) => {
    while (hits.length && hits[0] <= t - ms) hits.shift();
  };
  return {
    hit(t: number) {
      hits.push(t);
      drop(t);
    },
    average(t: number) {
      drop(t);
      return (hits.length * 1000) / ms;
    },
  };
}

export const ease = (shown: number, target: number, dt: number) => target + (shown - target) * Math.exp(-dt / SETTLE_MS);

export type Change = "start" | "stop" | null;

export function meter(best = 0) {
  const live = recent();
  const held = stretch();
  let shown = 0;
  let last = 0;
  let cheering = false;
  const judge = (t: number): Change => {
    if (live.span(t) >= FULL_MS) best = Math.max(best, live.rate(t));
    const avg = held.average(t);
    if (!cheering && avg > RECORD) return (cheering = true), "start";
    if (cheering && avg < KEEP) return (cheering = false), "stop";
    return null;
  };
  return {
    hit(t: number) {
      live.hit(t);
      held.hit(t);
      return judge(t);
    },
    tick(t: number) {
      shown = ease(shown, live.rate(t), t - last);
      last = t;
      return judge(t);
    },
    get shown() {
      return shown;
    },
    get best() {
      return best;
    },
    get cheering() {
      return cheering;
    },
    idle(t: number) {
      return !cheering && shown < 0.05 && live.span(t) === 0;
    },
  };
}
