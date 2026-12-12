import { pentatonic } from "./band";
import type { PartyFeature } from "./slots";

export const DEMOS: Record<string, PartyFeature> = {
  prism: { id: "demo:prism", shapes: [{ kind: "octahedron", weight: 3 }], material: { gloss: 0.9, opacity: 0.75, tints: ["crystal", "portal", "seafoam"] } },
  geodes: { id: "demo:geodes", shapes: [{ kind: "geode", weight: 4 }], material: { tints: ["moonlit", "paper-dim", "gold"] } },
  floaty: { id: "demo:floaty", physics: { gravity: 0.15, drag: 0.4, bounce: 0.4 } },
  swirl: {
    id: "demo:swirl",
    physics: { force: (b) => [-b.position[1] * 2.2, b.position[0] * 2.2, -b.position[2] * 0.6] },
  },
  drift: { id: "demo:drift", camera: { offset: (t) => [Math.sin(t.t * 0.4) * 1.5, Math.cos(t.t * 0.3) * 0.8, 0] } },
  berry: { id: "demo:berry", light: { colors: ["berry", "plum"], hue: 25, strobe: 0.4 } },
  bells: {
    id: "demo:bells",
    music: [{ id: "bells", gain: 0.8, play: (b) => (b.step % 8 === 6 ? [{ freq: pentatonic(5 + (b.bar % 5), 1), at: 0, dur: 0.6, gain: 0.05, type: "sine" }] : null) }],
  },
  stars: { id: "demo:stars", shapes: [{ kind: "star", weight: 2 }], spawn: { count: 0.5, size: 0.8 }, material: { glow: 0.5 } },
};
