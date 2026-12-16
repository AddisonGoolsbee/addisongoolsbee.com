import type { Vector3 } from "three";
import type { createWorldAudio } from "../../../engine/audio";
import { createSynth } from "../../../engine/rig/synth";

export function createHouseSound(audio: ReturnType<typeof createWorldAudio>, o: { air?: boolean } = {}) {
  const synth = createSynth(audio, 0.5);
  const low = synth.drone(65.41, "sine");
  const fifth = synth.drone(98, "sine");
  const air = o.air === false ? null : synth.drone(520, "noise", 0.6);
  let on = false;
  let lastTsk = -1;

  return {
    set(active: boolean) {
      on = active;
      synth.setMuted(!active);
      if (!active) [low, fifth, air].forEach((d) => d?.set(0));
    },
    frame(now: number, level: number) {
      if (!on) return;
      const swell = 0.5 + 0.5 * Math.sin(now * 0.21);
      low.set(0.047 + 0.016 * swell);
      fifth.set(0.019 + 0.013 * (1 - swell), 98 + level * 6);
      air?.set(0.019 + level * 0.032, 520 + level * 500);
    },
    chime(freq: number, gain: number, at: Vector3) {
      synth.tone(freq, { dur: 2.8, gain, attack: 0.004, from: at });
      synth.tone(freq * 2.76, { dur: 1.1, gain: gain * 0.28, attack: 0.002, from: at });
    },
    drip(at: Vector3) {
      synth.tone(1480, { dur: 0.16, gain: 0.13, to: 1180, from: at });
      synth.tone(2960, { dur: 0.06, gain: 0.037, from: at, at: 0.01 });
    },
    plop(at: Vector3, size: number) {
      synth.tone(520 - size * 200, { dur: 0.2, gain: 0.08 + size * 0.08, to: 260, from: at });
      synth.noise({ dur: 0.18, gain: 0.06 + size * 0.06, freq: 900, to: 300, q: 0.8, from: at });
    },
    tsk(now: number, at: Vector3) {
      if (now - lastTsk < 1.2) return;
      lastTsk = now;
      for (const t of [0, 0.14]) synth.noise({ dur: 0.035, gain: 0.89, freq: 4200, q: 4, at: t, from: at });
    },
    rattle(at: Vector3) {
      synth.tone(2350, { dur: 0.05, gain: 0.178, type: "triangle", from: at });
      synth.tone(2600, { dur: 0.05, gain: 0.142, type: "triangle", at: 0.06, from: at });
    },
    thud(at: Vector3, size: number, speed: number) {
      const k = Math.min(1, speed / 6);
      synth.noise({ dur: 0.1, gain: (0.05 + size * 0.12) * k, freq: 420, to: 160, q: 0.9, from: at });
      synth.tone(150 - size * 40, { dur: 0.12, gain: (0.04 + size * 0.06) * k, to: 90, from: at });
    },
    shh(at: Vector3) {
      synth.noise({ dur: 0.7, gain: 0.425, freq: 3800, to: 3000, q: 1.4, from: at });
    },
    dispose() {
      synth.dispose();
    },
  };
}

export type HouseSound = ReturnType<typeof createHouseSound>;
