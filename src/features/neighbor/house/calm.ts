export const CALM = {
  rise: 0.34,
  tau: 1.3,
  quiet: 0.03,
  slots: 8,
  life: 6,
  speed: 0.62,
  wave: 15,
  fade: 1.7,
  clap: 0.05,
  drip: 0.012,
};

export interface Ripple {
  x: number;
  z: number;
  t: number;
  amp: number;
}

export function rippleHeight(r: Ripple, x: number, z: number, now: number) {
  const age = now - r.t;
  if (age < 0 || age > CALM.life) return 0;
  const d = Math.hypot(x - r.x, z - r.z);
  const front = CALM.speed * age;
  const width = 0.16 + 0.12 * age;
  const off = d - front;
  return (r.amp * Math.exp(-age / CALM.fade) * Math.exp((-off * off) / (2 * width * width)) * Math.cos(CALM.wave * off)) / (1 + 1.5 * d);
}

export function ambientHeight(x: number, z: number, now: number, level: number) {
  return 0.004 * Math.sin(0.55 * now + x * 1.3 + z * 0.7) + level * 0.014 * Math.sin(now * 9.3 + x * 6.1 + z * 4.7);
}

export function surface(ripples: readonly Ripple[], x: number, z: number, now: number, level: number) {
  let h = ambientHeight(x, z, now, level);
  for (const r of ripples) h += rippleHeight(r, x, z, now);
  return h;
}

export function createCalm() {
  let level = 0;
  let claps = 0;
  const ripples: Ripple[] = [];

  const ripple = (x: number, z: number, now: number, amp: number) => {
    if (ripples.length >= CALM.slots) ripples.shift();
    ripples.push({ x, z, t: now, amp });
  };

  return {
    ripples: ripples as readonly Ripple[],
    get level() {
      return level;
    },
    get claps() {
      return claps;
    },
    get calm() {
      return level < CALM.quiet;
    },
    ripple,
    clap(now: number, x: number, z: number) {
      claps++;
      level = Math.min(1, level + CALM.rise * (1 - 0.5 * level));
      ripple(x, z, now, CALM.clap * (0.6 + 0.4 * level));
    },
    step(dt: number, now: number) {
      level *= Math.exp(-dt / CALM.tau);
      if (level < 1e-4) level = 0;
      while (ripples.length && now - ripples[0].t > CALM.life) ripples.shift();
    },
  };
}

export type Calm = ReturnType<typeof createCalm>;
