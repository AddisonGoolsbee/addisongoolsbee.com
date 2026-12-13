import { createWorldAudio } from "../../engine/audio";

export function createSound() {
  const audio = createWorldAudio();
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let rumble: GainNode | null = null;
  let loops: AudioScheduledSourceNode[] = [];
  let muted = false;
  let last = 0;

  const ensure = () => {
    const shared = audio.ctx;
    if (!shared || ctx === shared) return;
    ctx = shared;
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.45;
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const drone = ctx.createOscillator();
    drone.frequency.value = 43;
    const drone2 = ctx.createOscillator();
    drone2.frequency.value = 43.6;
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.05;
    drone.connect(droneGain);
    drone2.connect(droneGain);
    droneGain.connect(master);
    const bed = ctx.createBufferSource();
    bed.buffer = noise;
    bed.loop = true;
    const low = ctx.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.value = 220;
    rumble = ctx.createGain();
    rumble.gain.value = 0;
    bed.connect(low).connect(rumble).connect(master);
    drone.start();
    drone2.start();
    bed.start();
    loops = [drone, drone2, bed];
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
    src.start(now, Math.random());
    src.stop(now + length + 0.05);
  };

  const tone = (from: number, to: number, gain: number, length: number, type: OscillatorType = "sine", at = 0) => {
    ensure();
    if (!ctx || !master || muted) return;
    const now = ctx.currentTime + at;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, now);
    o.frequency.exponentialRampToValueAtTime(to, now + length);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(gain, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + length);
    o.connect(g).connect(master);
    o.start(now);
    o.stop(now + length + 0.05);
  };

  return {
    unlock: ensure,
    ratchet: () => burst(2600, 9, 0.12, 0.03),
    turning(level: number) {
      if (ctx && rumble) rumble.gain.setTargetAtTime(muted ? 0 : Math.min(0.25, level * 0.6), ctx.currentTime, 0.1);
    },
    creak: (pitch: number) => tone(180 + pitch * 60, 140 + pitch * 40, 0.05, 0.25, "sawtooth"),
    balanced: () => {
      tone(880, 878, 0.12, 1.4, "triangle");
      tone(1320, 1318, 0.06, 1.6, "sine", 0.12);
    },
    lid: () => burst(500, 2, 0.15, 0.4, "lowpass"),
    bell: () => {
      tone(2093, 2090, 0.18, 1.6, "sine");
      tone(5230, 5225, 0.05, 0.6, "sine");
    },
    gone: () => {
      tone(420, 40, 0.12, 1.2, "sine");
      burst(300, 1, 0.08, 1, "lowpass");
    },
    clatter: () => {
      for (let i = 0; i < 4; i++) tone(300 + Math.random() * 500, 120, 0.08, 0.12, "square", i * 0.09);
      tone(1200, 1190, 0.08, 0.3, "triangle", 0.45);
    },
    take: () => tone(700, 1400, 0.1, 0.25, "triangle"),
    grow: () => {
      for (let i = 0; i < 5; i++) tone(220 * (i + 1), 220 * (i + 1) * 1.01, 0.05, 2.4, "sine", i * 0.2);
    },
    impact: (speed: number, mass: number) => {
      ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      if (now - last < 0.04) return;
      last = now;
      burst(Math.max(140, 1600 / Math.sqrt(Math.max(0.05, mass))), 2, Math.min(0.3, (speed / 8) ** 1.4), 0.2);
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
      ctx = master = rumble = null;
    },
  };
}
