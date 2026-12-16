import { placeSound, type XYZ } from "../../engine/audio";
import { quantumStart } from "../../engine/audio/oscillator";
import { play } from "../../engine/sound";
import { CHARS_PER_SECOND, type Mood } from "./dialogue";

const VOICE: Record<Mood, { pitch: number; spread: number; gain: number; length: number }> = {
  flat: { pitch: 196, spread: 0.12, gain: 0.26, length: 0.07 },
  cross: { pitch: 165, spread: 0.22, gain: 0.29, length: 0.06 },
  loud: { pitch: 247, spread: 0.3, gain: 0.315, length: 0.075 },
  soft: { pitch: 220, spread: 0.08, gain: 0.238, length: 0.09 },
};

export const blipPitch = (char: string, mood: Mood) => {
  const v = VOICE[mood];
  const k = ((char.toLowerCase().charCodeAt(0) * 37) % 11) / 10 - 0.5;
  return v.pitch * 2 ** (k * v.spread * 2);
};

export function blip(char: string, mood: Mood, loud = false, at?: XYZ) {
  const v = VOICE[mood];
  const f = blipPitch(char, mood) * (loud ? 1.12 : 1);
  play("neighbor.blip", (ctx, out, t) => {
    const end = t + v.length;
    const into = placeSound(out, at, 1.5, 24);
    if (!into) return t;
    const carrier = ctx.createOscillator();
    carrier.type = "square";
    carrier.frequency.value = f * 1.06;
    carrier.frequency.setValueAtTime(f * 1.06, t);
    carrier.frequency.exponentialRampToValueAtTime(f * 0.94, end);
    const wobble = ctx.createOscillator();
    wobble.frequency.value = 38;
    const depth = ctx.createGain();
    depth.gain.value = f * 0.09;
    wobble.connect(depth).connect(carrier.frequency);
    const ring = ctx.createOscillator();
    ring.type = "sine";
    ring.frequency.value = f * 1.5;
    const ringed = ctx.createGain();
    ringed.gain.value = 0;
    ring.connect(ringed.gain);
    const formant = ctx.createBiquadFilter();
    formant.type = "bandpass";
    formant.frequency.setValueAtTime(f * 4.2, t);
    formant.frequency.exponentialRampToValueAtTime(f * 2.6, end);
    formant.Q.value = 3;
    const env = ctx.createGain();
    env.gain.value = 0;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(v.gain * (loud ? 1.4 : 1), t + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, end);
    carrier.connect(ringed).connect(formant).connect(env).connect(into);
    for (const o of [carrier, wobble, ring]) {
      o.start(quantumStart(ctx, t));
      o.stop(end + 0.02);
    }
    return end + 0.02;
  });
}

export function speak(text: string, mood: Mood = "flat") {
  let n = 0;
  [...text].forEach((ch, i) => {
    if (!/[\p{L}\p{N}]/u.test(ch) || n++ % 2) return;
    setTimeout(() => blip(ch, mood, ch !== ch.toLowerCase()), (i * 1000) / CHARS_PER_SECOND);
  });
}
