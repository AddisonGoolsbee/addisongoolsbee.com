import { createWorldAudio, type Ear, type XYZ } from "../../engine/audio";

export function createSound() {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let last = 0;
  const audio = createWorldAudio();

  const ensure = () => {
    const shared = audio.ctx;
    if (!shared || ctx === shared) return;
    ctx = shared;
    master = ctx.createGain();
    master.gain.value = 1.43;
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
  };

  return {
    unlock() {
      ensure();
    },
    listen: (source: () => Ear) => audio.listen(source),
    impact(speed: number, mass: number, at?: XYZ) {
      ensure();
      const out = master && audio.place(master, at);
      if (!ctx || !master || !noise || !out) return;
      const now = ctx.currentTime;
      if (now - last < 0.035) return;
      last = now;
      const src = ctx.createBufferSource();
      src.buffer = noise;
      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = Math.max(180, 1600 / Math.sqrt(Math.max(0.1, mass)));
      band.Q.value = 2.5;
      const gain = ctx.createGain();
      gain.gain.value = Math.min(0.58, 1.64 * (speed / 12) ** 1.4);
      src.connect(band).connect(gain).connect(out);
      src.start(now);
    },
    whoosh() {
      ensure();
      if (!ctx || !master) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(720, now + 0.5);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.12, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
      osc.connect(gain).connect(master);
      osc.start(now);
      osc.stop(now + 0.75);
    },
    suspend() {
      audio.hold("pause", true);
    },
    resume() {
      audio.hold("pause", false);
    },
    dispose() {
      const m = master;
      m?.gain.setTargetAtTime(0, m.context.currentTime, 0.02);
      setTimeout(() => m?.disconnect(), 150);
      audio.dispose();
      ctx = master = null;
    },
  };
}
