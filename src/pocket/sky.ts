import type { Defs } from "./types";

export const SKY_PLACES = {
  sprig: "moon:sprig",
  locket: "moon:locket",
  inkwell: "moon:inkwell",
} as const;

export const SKY_DELAYS = { grow: 1800, light: 2000 } as const;

export const sky: Defs = {
  items: [
    { id: "sky-pear", name: "Tiny Pear", blurb: "From the only tree on a planet you can walk round in four seconds. Ripe on one side.", model: { shape: "orb", color: "#c9d96b", accent: "#7a5a2e" } },
    { id: "sky-echo", name: "Bottled Echo", blurb: "Corked inside a hollow planet. If you listen closely it is still saying hello.", model: { shape: "orb", color: "#6fe9ff", accent: "#fffdf6" } },
    { id: "sky-grit", name: "Ring Grit", blurb: "A pinch of a planet's ring. It keeps trying to orbit your finger.", model: { shape: "ring", color: "#e8d6a8", accent: "#ffcf3f" } },
    { id: "sky-root", name: "Square Root", blurb: "Dug out of the bottom of a cube planet. Exactly as square as you would expect.", model: { shape: "box", color: "#b07a45", accent: "#7fe283" } },
    { id: "sky-night", name: "Scrap of Night", blurb: "Torn off a planet nobody ever lit. Darker in the pocket than out of it.", model: { shape: "shard", color: "#1a2138", accent: "#a26bff" } },
    { id: "sky-sapling", name: "Pocket Sapling", blurb: "A pear seed with a square root.", model: { shape: "gem", color: "#7fe283", accent: "#c9d96b" } },
    { id: "sky-orbit", name: "Pocket Orbit", blurb: "Ring grit going round a scrap of night. It will not stop, and it glows a bit.", model: { shape: "ring", color: "#a26bff", accent: "#ffcf3f" } },
  ],
  unlocks: [
    { id: "sky-grove", name: "A Second Tree", blurb: "Two trees now. Practically a forest.", model: { shape: "gem", color: "#2fc6b3", accent: "#c9d96b" } },
    { id: "sky-lantern", name: "A Lit Inkwell", blurb: "Little lights go round it now.", model: { shape: "orb", color: "#ffcf3f", accent: "#a26bff" } },
  ],
  places: [
    { id: SKY_PLACES.sprig, world: "moon" },
    { id: SKY_PLACES.locket, world: "moon" },
    { id: SKY_PLACES.inkwell, world: "moon" },
  ],
  recipes: [
    { a: "sky-pear", b: "sky-root", makes: "sky-sapling" },
    { a: "sky-night", b: "sky-grit", makes: "sky-orbit" },
  ],
  uses: [
    { item: "sky-sapling", place: SKY_PLACES.sprig, unlock: "sky-grove", delay: SKY_DELAYS.grow },
    { item: "sky-orbit", place: SKY_PLACES.inkwell, unlock: "sky-lantern", delay: SKY_DELAYS.light },
  ],
};

let registered = false;

export function registerSky(target: { register(defs: Defs): void }) {
  if (registered) return;
  registered = true;
  target.register(sky);
}
