import { quantumStart } from "../../../engine/audio/oscillator";
import { acquireAudio, sharedAudio } from "../../../engine/audio";

export function createRoomSound() {
  const release = acquireAudio();
  let wired: AudioContext | null = null;
  let out: GainNode | null = null;

  const voice = () => {
    const ctx = sharedAudio();
    if (ctx && ctx !== wired) {
      wired = ctx;
      out = ctx.createGain();
      out.gain.value = 1.07;
      out.connect(ctx.destination);
    }
    return ctx && out ? { ctx, out } : null;
  };

  const blip = (freq: number, at: number, length: number, type: OscillatorType, gain: number, to = freq) => {
    const v = voice();
    if (!v) return;
    const { ctx, out } = v;
    const t = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length);
    env.gain.value = 0;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(gain, t + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(env).connect(out);
    osc.start(quantumStart(ctx, t));
    osc.stop(t + length + 0.02);
  };

  return {
    tick() {
      blip(880, 0, 0.05, "square", 0.067, 660);
    },
    coin() {
      blip(988, 0, 0.08, "square", 0.072);
      blip(1319, 0.08, 0.28, "square", 0.072);
    },
    chime() {
      blip(1568, 0, 0.12, "sine", 0.088);
      blip(2093, 0.06, 0.16, "sine", 0.08);
      blip(2637, 0.12, 0.3, "sine", 0.072);
    },
    clack() {
      blip(180, 0, 0.06, "square", 0.08, 90);
    },
    clink() {
      blip(2400, 0, 0.09, "triangle", 0.14, 1900);
      blip(3100, 0.03, 0.12, "triangle", 0.08, 2600);
    },
    thunk() {
      blip(90, 0, 0.18, "sine", 0.3, 45);
    },
    whirr(length: number) {
      blip(70, 0, length, "sawtooth", 0.11, 95);
    },
    buzz() {
      blip(110, 0, 0.35, "square", 0.1, 100);
    },
    whoosh(up: boolean) {
      blip(up ? 140 : 520, 0, 0.6, "sawtooth", 0.12, up ? 520 : 140);
    },
    dispose() {
      release();
      wired = out = null;
    },
  };
}
