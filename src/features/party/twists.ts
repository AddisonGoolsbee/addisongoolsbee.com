import { semitone } from "./band";
import type { PartyFeature } from "./slots";

export const TWISTS: readonly PartyFeature[] = [
  { id: "party:twist:giants", spawn: { size: 1.55, count: -0.45 } },
  { id: "party:twist:crystal", shapes: [{ kind: "octahedron", weight: 2 }], material: { glow: 0.3, gloss: 0.7 } },
  { id: "party:twist:moon", physics: { gravity: 0.4, bounce: 0.3 } },
  { id: "party:twist:tilt", camera: { roll: (t) => Math.sin(t.beat * (Math.PI / 8)) * 0.18, zoom: (t) => 1 + 0.06 * Math.sin(t.beat * (Math.PI / 4)) } },
  {
    id: "party:twist:chorus",
    light: { hue: 150, pulse: 0.6 },
    music: [
      {
        id: "choir",
        play: (b) => (b.step === 8 ? [b.chord[0], b.chord[2]].map((s) => ({ freq: semitone(s, 0), at: 0, dur: 0.9, gain: 0.04, type: "sine" as const, attack: 0.2 })) : null),
      },
    ],
  },
  { id: "party:twist:hail", spawn: { count: 0.9, size: 0.55 }, shapes: [{ kind: "tetrahedron" }, { kind: "star" }] },
];

export const twistsFor = (level: number) => TWISTS.slice(0, Math.max(0, level));
