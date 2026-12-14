import { quantumStart } from "../../engine/audio/oscillator";
import { createWorldAudio } from "../../engine/audio";

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];

export function createSound() {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  const audio = createWorldAudio();

  const ensure = () => {
    const shared = audio.ctx;
    if (!shared || ctx === shared) return;
    ctx = shared;
    master = ctx.createGain();
    master.gain.value = 1.12;
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  };

  const envelope = (gain: GainNode, at: number, peak: number, attack: number, decay: number) => {
    gain.gain.value = 0;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  };

  const tone = (type: OscillatorType, from: number, to: number, peak: number, decay: number, delay = 0, attack = 0.006) => {
    ensure();
    if (!ctx || !master) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = from;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + decay);
    const g = ctx.createGain();
    envelope(g, t, peak, attack, decay);
    o.connect(g).connect(master);
    o.start(quantumStart(ctx, t));
    o.stop(t + attack + decay + 0.05);
  };

  const hiss = (freq: number, to: number, peak: number, decay: number, q = 1) => {
    ensure();
    if (!ctx || !master || !noise) return;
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
  const plunk = () => (tone("sine", 520, 260, 0.157, 0.18), tone("sine", 780, 780, 0.067, 0.4, 0.12));
  let lamps = 0;
  const cues: Record<string, () => void> = {
    "divot:cup:0": plunk,
    "divot:cup:1": plunk,
    "divot:cup:2": plunk,
    "divot:lamp": () => tone("sine", note(lamps, 1046.5), note(lamps + 1, 1046.5), 0.095 * 0.85 ** lamps++, 0.05),
    "divot:gate": () => ((lamps = 0), tone("triangle", 620, 380, 0.13, 0.06), hiss(2600, 1400, 0.093, 0.03, 3)),
    "wick:rattle": () => (tone("square", 320, 210, 0.067, 0.05), tone("square", 300, 190, 0.053, 0.05, 0.07), hiss(1400, 700, 0.107, 0.06, 4)),
    "wick:pop": () => (tone("sine", 150, 55, 0.12, 0.3, 0.05), tone("triangle", 420, 1260, 0.13, 0.22, 0.11)),
    "squall:hit": () => (hiss(3200, 500, 0.46, 0.2, 2), tone("sawtooth", 200, 60, 0.082, 0.32, 0.05)),
    "squall:bonk": () => (tone("square", 1240, 1210, 0.0255, 0.55, 0.05), tone("triangle", 1865, 1840, 0.0357, 0.7, 0.05), tone("sine", 620, 610, 0.0463, 0.5, 0.05)),
    "orrery:tick": () => tone("sine", 1320, 1320, 0.093, 0.07),
    "orrery:chime": () => (tone("triangle", 988, 988, 0.088, 0.6), tone("sine", 1480, 1480, 0.048, 0.7, 0.03)),
    "divot:hit:putt": () => (tone("triangle", 1500, 650, 0.238, 0.09), hiss(2600, 1200, 0.238, 0.075, 3)),
    "divot:hit:drive": () => (tone("triangle", 1100, 420, 0.238, 0.12), hiss(2000, 800, 0.259, 0.1, 3)),
  };
  let glints = 0;
  let glintAt = 0;

  return {
    jump: () => tone("triangle", 330, 620, 0.215, 0.14, 0, 0.028),
    long: () => (tone("triangle", 280, 520, 0.207, 0.22, 0, 0.028), hiss(900, 2400, 0.082, 0.3)),
    high: () => tone("triangle", 300, 900, 0.179, 0.3, 0, 0.028),
    spin: () => hiss(1100, 2400, 0.55, 0.28, 2),
    pound: () => tone("sine", 700, 260, 0.118, 0.18),
    slam: (k: number) => (tone("sine", 140, 50, 0.105 * k, 0.28), hiss(400, 120, 0.061 * k, 0.25)),
    kick: () => (tone("square", 420, 640, 0.2, 0.1), hiss(600, 1600, 0.15, 0.12)),
    land: (speed: number) => speed > 2 && hiss(320, 140, Math.min(1, 0.2 * speed), 0.2),
    bounce: () => tone("sine", 220, 880, 0.13, 0.35, 0.05),
    bloom: () => (tone("sine", 260, 1040, 0.114, 0.55), hiss(500, 3000, 0.031, 0.6)),
    lit: () => [0, 2, 4, 7].forEach((k, i) => tone("triangle", note(k, 392), note(k, 392), 0.106, 0.9, i * 0.09)),
    glint: (now: number) => {
      glints = now - glintAt < 1.6 ? glints + 1 : 0;
      glintAt = now;
      tone("sine", note(glints, 880), note(glints, 880) * 1.01, 0.15, 0.25);
    },
    die: () => tone("sawtooth", 420, 90, 0.247, 0.5),
    crumble: () => hiss(260, 90, 1.76, 0.3),
    click: () => tone("square", 900, 600, 0.078, 0.05),
    petal: (open: boolean) => (open ? (tone("sine", 520, 780, 0.13, 0.25), tone("sine", 780, 1170, 0.077, 0.3, 0.06)) : tone("sine", 240, 200, 0.088, 0.15)),
    cue: (event: string) => cues[event]?.(),
    hold: (reason: string, on: boolean) => audio.hold(reason, on),
    dispose() {
      master?.disconnect();
      audio.dispose();
    },
  };
}

export type Sound = ReturnType<typeof createSound>;
