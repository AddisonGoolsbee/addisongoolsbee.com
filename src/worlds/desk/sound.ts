import { createWorldAudio } from "../../engine/audio";

export function createSound() {
  const audio = createWorldAudio();
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let buzz: GainNode | null = null;
  let loops: AudioScheduledSourceNode[] = [];
  let muted = false;
  let last = 0;
  let tickAt = 0;

  const ensure = () => {
    const shared = audio.ctx;
    if (!shared || ctx === shared) return;
    ctx = shared;
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.45;
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const hum = ctx.createOscillator();
    hum.frequency.value = 60;
    const humGain = ctx.createGain();
    humGain.gain.value = 0.025;
    hum.connect(humGain).connect(master);
    const wing = ctx.createOscillator();
    wing.type = "sawtooth";
    wing.frequency.value = 190;
    const trem = ctx.createOscillator();
    trem.frequency.value = 23;
    const tremGain = ctx.createGain();
    tremGain.gain.value = 18;
    trem.connect(tremGain).connect(wing.frequency);
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 900;
    band.Q.value = 1.2;
    buzz = ctx.createGain();
    buzz.gain.value = 0;
    wing.connect(band).connect(buzz).connect(master);
    hum.start();
    wing.start();
    trem.start();
    loops = [hum, wing, trem];
  };

  const burst = (freq: number, q: number, gain: number, length: number, type: BiquadFilterType = "bandpass") => {
    ensure();
    if (!ctx || !master || !noise || muted) return;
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
    src.connect(f).connect(g).connect(master);
    src.start(now, Math.random() * 0.5);
    src.stop(now + length + 0.05);
  };

  const tone = (from: number, to: number, gain: number, length: number, type: OscillatorType = "sine") => {
    ensure();
    if (!ctx || !master || muted) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, now);
    o.frequency.exponentialRampToValueAtTime(to, now + length);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(gain, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + length);
    o.connect(g).connect(master);
    o.start(now);
    o.stop(now + length + 0.05);
  };

  return {
    unlock: ensure,
    key: (col: number, row: number) => {
      burst(900 + col * 60 - row * 80, 4, 0.12, 0.07);
      tone(160 + col * 8, 90, 0.05, 0.12, "triangle");
    },
    button: (down: boolean) => {
      burst(down ? 1400 : 2200, 3, 0.3, 0.06);
      tone(down ? 120 : 180, 60, 0.12, 0.1, "square");
    },
    lamp: () => burst(3000, 2, 0.2, 0.05),
    notch: () => burst(4000, 8, 0.05, 0.03),
    take: () => tone(700, 1400, 0.1, 0.25, "triangle"),
    tick: (t: number) => {
      ensure();
      if (!ctx || t - tickAt < 1) return;
      tickAt = t;
      burst(600, 10, 0.05, 0.05);
    },
    impact: (speed: number, mass: number) => {
      ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      if (now - last < 0.04) return;
      last = now;
      burst(Math.max(120, 1300 / Math.sqrt(Math.max(0.1, mass))), 2, Math.min(0.3, (speed / 12) ** 1.4), 0.22);
    },
    buzz(level: number) {
      if (ctx && buzz) buzz.gain.setTargetAtTime(muted ? 0 : level * 0.06, ctx.currentTime, 0.08);
    },
    setMuted(m: boolean) {
      muted = m;
      audio.hold("mute", m);
      if (master) master.gain.setTargetAtTime(m ? 0 : 0.45, master.context.currentTime, 0.03);
    },
    suspend: () => audio.hold("pause", true),
    resume: () => audio.hold("pause", false),
    dispose() {
      const [m, ls] = [master, loops];
      m?.gain.setTargetAtTime(0, m.context.currentTime, 0.02);
      setTimeout(() => {
        for (const l of ls) l.stop();
        m?.disconnect();
      }, 150);
      loops = [];
      audio.dispose();
      ctx = master = buzz = null;
    },
  };
}
