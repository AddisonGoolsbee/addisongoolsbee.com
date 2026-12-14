export const RECORD = 19.5;
export const KEEP = 19;
export const HOLD_MS = 3000;
export const TAU_MS = 1000;
export const SETTLE_MS = 120;

export function pulse(tau = TAU_MS) {
  let level = 0;
  let at = 0;
  const read = (t: number) => level * Math.exp(-Math.max(0, t - at) / tau);
  return {
    hit(t: number) {
      level = read(t) + 1000 / tau;
      at = t;
    },
    read,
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
  const live = pulse();
  const held = stretch();
  let shown = 0;
  let last = 0;
  let cheering = false;
  const judge = (t: number): Change => {
    const avg = held.average(t);
    best = Math.max(best, avg);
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
      shown = ease(shown, live.read(t), t - last);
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
      return !cheering && shown < 0.05 && live.read(t) < 0.05;
    },
  };
}
