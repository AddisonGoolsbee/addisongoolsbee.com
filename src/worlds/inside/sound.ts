import { createWorldAudio } from "../../engine/audio";

export function createSound() {
  const audio = createWorldAudio();
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let muffle: BiquadFilterNode | null = null;
  let noise: AudioBuffer | null = null;
  let loops: AudioScheduledSourceNode[] = [];
  let muted = false;
  let last = 0;

  const ensure = () => {
    const shared = audio.ctx;
    if (!shared || ctx === shared) return;
    ctx = shared;
    muffle = ctx.createBiquadFilter();
    muffle.type = "lowpass";
    muffle.frequency.value = 12000;
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.45;
    muffle.connect(master).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const hum = ctx.createOscillator();
    hum.type = "sine";
    hum.frequency.value = 52;
    const humGain = ctx.createGain();
    humGain.gain.value = 0.05;
    hum.connect(humGain).connect(muffle);
    const lap = ctx.createBufferSource();
    lap.buffer = noise;
    lap.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 420;
    band.Q.value = 0.7;
    const lapGain = ctx.createGain();
    lapGain.gain.value = 0.035;
    const wob = ctx.createOscillator();
    wob.frequency.value = 1 / 6.6;
    const wobGain = ctx.createGain();
    wobGain.gain.value = 0.02;
    wob.connect(wobGain).connect(lapGain.gain);
    lap.connect(band).connect(lapGain).connect(muffle);
    hum.start();
    lap.start();
    wob.start();
    loops = [hum, lap, wob];
  };

  const burst = (freq: number, q: number, gain: number, length: number, type: BiquadFilterType = "bandpass") => {
    ensure();
    if (!ctx || !muffle || !noise || muted) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + length);
    src.connect(f).connect(g).connect(muffle);
    src.start(now, Math.random());
    src.stop(now + length + 0.05);
  };

  const tone = (from: number, to: number, gain: number, length: number, type: OscillatorType = "sine") => {
    ensure();
    if (!ctx || !muffle || muted) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, now);
    o.frequency.exponentialRampToValueAtTime(to, now + length);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(gain, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + length);
    o.connect(g).connect(muffle);
    o.start(now);
    o.stop(now + length + 0.05);
  };

  return {
    unlock: ensure,
    pop: () => {
      tone(900, 2400, 0.08, 0.09);
      burst(3200, 1.5, 0.05, 0.08);
    },
    creak: () => tone(140, 95, 0.06, 0.35, "sawtooth"),
    crack: () => {
      burst(1800, 0.8, 0.35, 0.18, "highpass");
      tone(220, 80, 0.12, 0.2, "square");
    },
    click: () => burst(2600, 6, 0.08, 0.04),
    gush: () => burst(700, 0.4, 0.4, 2.2, "lowpass"),
    plunge: () => {
      burst(500, 0.6, 0.25, 0.7, "lowpass");
      tone(300, 90, 0.08, 0.6);
    },
    surface: () => burst(1400, 0.8, 0.12, 0.35),
    take: () => tone(660, 1320, 0.1, 0.25, "triangle"),
    impact: (speed: number, mass: number) => {
      ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      if (now - last < 0.04) return;
      last = now;
      burst(Math.max(160, 1400 / Math.sqrt(Math.max(0.1, mass))), 2.5, Math.min(0.3, (speed / 12) ** 1.4), 0.2);
    },
    underwater(on: boolean) {
      if (!ctx || !muffle) return;
      muffle.frequency.setTargetAtTime(on ? 420 : 12000, ctx.currentTime, 0.12);
    },
    setMuted(m: boolean) {
      muted = m;
      audio.hold("mute", m);
      if (master) master.gain.setTargetAtTime(m ? 0 : 0.45, master.context.currentTime, 0.03);
    },
    suspend: () => audio.hold("pause", true),
    resume: () => audio.hold("pause", false),
    dispose() {
      const [m, ls, mf] = [master, loops, muffle];
      m?.gain.setTargetAtTime(0, m.context.currentTime, 0.02);
      setTimeout(() => {
        for (const l of ls) l.stop();
        m?.disconnect();
        mf?.disconnect();
      }, 150);
      loops = [];
      audio.dispose();
      ctx = master = muffle = null;
    },
  };
}

export type Sound = ReturnType<typeof createSound>;
