const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28];
const ROOT = 293.66;

export interface Chimes {
  ring(height: number, weight: number): void;
  pause(paused: boolean): void;
  dispose(): void;
}

export const pitchOf = (height: number) => {
  const step = SCALE[Math.min(SCALE.length - 1, Math.max(0, Math.round(((height + 1) / 2) * (SCALE.length - 1))))];
  return ROOT * 2 ** (step / 12);
};

export function createChimes(): Chimes {
  const ctx = new AudioContext();
  const master = ctx.createGain();
  master.gain.value = 0.16;
  const echo = ctx.createDelay(1);
  echo.delayTime.value = 0.23;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.32;
  const wet = ctx.createGain();
  wet.gain.value = 0.35;
  master.connect(ctx.destination);
  master.connect(echo);
  echo.connect(feedback);
  feedback.connect(echo);
  echo.connect(wet);
  wet.connect(ctx.destination);
  let last = 0;

  return {
    ring(height, weight) {
      const now = ctx.currentTime;
      if (now - last < 0.045) return;
      last = now;
      const freq = pitchOf(height);
      const gain = ctx.createGain();
      const level = 0.25 + 0.5 * Math.min(1, weight);
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(level, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + 1.1);
      gain.connect(master);
      for (const [ratio, amp, type] of [[1, 1, "sine"], [2.01, 0.18, "triangle"]] as const) {
        const osc = ctx.createOscillator();
        const partial = ctx.createGain();
        osc.type = type;
        osc.frequency.value = freq * ratio;
        partial.gain.value = amp;
        osc.connect(partial);
        partial.connect(gain);
        osc.start(now);
        osc.stop(now + 1.15);
      }
    },
    pause(paused) {
      if (paused) ctx.suspend();
      else ctx.resume();
    },
    dispose() {
      ctx.close();
    },
  };
}
