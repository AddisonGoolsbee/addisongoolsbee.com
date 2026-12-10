export function createRoomSound() {
  let ctx: AudioContext | null = null;
  let out: GainNode | null = null;

  const blip = (freq: number, at: number, length: number, type: OscillatorType, gain: number, to = freq) => {
    if (!ctx || !out) return;
    const t = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(gain, t + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(env).connect(out);
    osc.start(t);
    osc.stop(t + length + 0.02);
  };

  return {
    unlock() {
      if (ctx) return;
      ctx = new AudioContext();
      out = ctx.createGain();
      out.gain.value = 0.12;
      out.connect(ctx.destination);
    },
    tick() {
      blip(880, 0, 0.05, "square", 0.12, 660);
    },
    coin() {
      blip(988, 0, 0.08, "square", 0.18);
      blip(1319, 0.08, 0.28, "square", 0.18);
    },
    chime() {
      blip(1568, 0, 0.12, "sine", 0.22);
      blip(2093, 0.06, 0.16, "sine", 0.2);
      blip(2637, 0.12, 0.3, "sine", 0.18);
    },
    whoosh(up: boolean) {
      blip(up ? 140 : 520, 0, 0.6, "sawtooth", 0.06, up ? 520 : 140);
    },
    pause() {
      void ctx?.suspend();
    },
    resume() {
      void ctx?.resume();
    },
    dispose() {
      void ctx?.close();
      ctx = null;
      out = null;
    },
  };
}
