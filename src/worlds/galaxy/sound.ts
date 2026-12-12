import { createWorldAudio } from "../../engine/audio";
import { setJugMuted } from "../../engine/props/jug";

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];

export function createSound(muted: boolean) {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let isMuted = muted;
  setJugMuted(muted);
  const audio = createWorldAudio();
  audio.hold("mute", muted);

  const ensure = () => {
    const shared = audio.ctx;
    if (!shared || ctx === shared) return;
    ctx = shared;
    master = ctx.createGain();
    master.gain.value = isMuted ? 0 : 0.2;
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  };

  const envelope = (gain: GainNode, at: number, peak: number, attack: number, decay: number) => {
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  };

  const tone = (type: OscillatorType, from: number, to: number, peak: number, decay: number, delay = 0) => {
    ensure();
    if (!ctx || !master || isMuted) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + decay);
    const g = ctx.createGain();
    envelope(g, t, peak, 0.006, decay);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + decay + 0.05);
  };

  const hiss = (freq: number, to: number, peak: number, decay: number, q = 1) => {
    ensure();
    if (!ctx || !master || !noise || isMuted) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(to, t + decay);
    f.Q.value = q;
    const g = ctx.createGain();
    envelope(g, t, peak, 0.01, decay);
    src.connect(f).connect(g).connect(master);
    src.start(t, Math.random() * 0.4, decay + 0.05);
  };

  const note = (i: number, base = 523.25) => base * 2 ** (PENTA[i % PENTA.length] / 12);
  let glints = 0;
  let glintAt = 0;

  return {
    jump: () => tone("triangle", 330, 620, 0.22, 0.14),
    long: () => (tone("triangle", 280, 520, 0.2, 0.22), hiss(900, 2400, 0.08, 0.3)),
    high: () => tone("triangle", 300, 900, 0.22, 0.3),
    spin: () => hiss(1200, 3200, 0.12, 0.28, 3),
    pound: () => tone("sine", 700, 260, 0.14, 0.18),
    slam: (k: number) => (tone("sine", 140, 50, 0.35 * k, 0.28), hiss(400, 120, 0.2 * k, 0.25)),
    kick: () => (tone("square", 420, 640, 0.08, 0.1), hiss(600, 1600, 0.06, 0.12)),
    land: (speed: number) => speed > 2 && hiss(320, 140, Math.min(0.2, 0.03 * speed), 0.12),
    bounce: () => tone("sine", 220, 880, 0.26, 0.35),
    bloom: () => (tone("sine", 260, 1040, 0.22, 0.55), hiss(500, 3000, 0.06, 0.6)),
    lit: () => [0, 2, 4, 7].forEach((k, i) => tone("triangle", note(k, 392), note(k, 392), 0.16, 0.9, i * 0.09)),
    glint: (now: number) => {
      glints = now - glintAt < 1.6 ? glints + 1 : 0;
      glintAt = now;
      tone("sine", note(glints, 880), note(glints, 880) * 1.01, 0.12, 0.25);
    },
    die: () => tone("sawtooth", 420, 90, 0.08, 0.5),
    crumble: () => hiss(260, 90, 0.12, 0.3),
    click: () => tone("square", 900, 600, 0.05, 0.05),
    petal: (open: boolean) => (open ? (tone("sine", 520, 780, 0.12, 0.25), tone("sine", 780, 1170, 0.07, 0.3, 0.06)) : tone("sine", 240, 200, 0.08, 0.15)),
    setMuted(m: boolean) {
      isMuted = m;
      setJugMuted(m);
      audio.hold("mute", m);
      if (master) master.gain.value = m ? 0 : 0.2;
    },
    hold: (reason: string, on: boolean) => audio.hold(reason, on),
    dispose() {
      master?.disconnect();
      audio.dispose();
    },
  };
}

export type Sound = ReturnType<typeof createSound>;
