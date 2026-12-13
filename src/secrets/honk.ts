let ctx: AudioContext | undefined;

export function honk() {
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  const t = ctx.currentTime + 0.05;
  const out = ctx.createGain();
  out.gain.value = 0.25;
  const nose = ctx.createBiquadFilter();
  nose.type = "bandpass";
  nose.frequency.value = 1150;
  nose.Q.value = 3;
  nose.connect(out).connect(ctx.destination);
  for (const [at, len] of [
    [0, 0.22],
    [0.3, 0.34],
  ]) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(420, t + at);
    osc.frequency.exponentialRampToValueAtTime(330, t + at + len);
    env.gain.setValueAtTime(0.0001, t + at);
    env.gain.exponentialRampToValueAtTime(1, t + at + 0.03);
    env.gain.setValueAtTime(1, t + at + len - 0.06);
    env.gain.exponentialRampToValueAtTime(0.0001, t + at + len);
    osc.connect(env).connect(nose);
    osc.start(t + at);
    osc.stop(t + at + len + 0.02);
  }
}
