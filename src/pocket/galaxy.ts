import { pair } from "./rules";
import type { Defs } from "./types";

export const GALAXY_PLACES = { wick: "galaxy:wick" } as const;

export const galaxy: Defs = {
  items: [
    { id: "galaxy-wick", name: "Spare Wick", blurb: "Snipped off a lighthouse. Still warm at one end.", model: { shape: "shard", color: "#fffdf6", accent: "#ffcf3f" } },
    { id: "galaxy-hum", name: "Kept Hum", blurb: "A planet's lullaby, folded small. Hums in the dark.", model: { shape: "disc", color: "#a26bff", accent: "#6fe9ff" } },
    { id: "galaxy-sparkler", name: "Ring Sparkler", blurb: "Ring grit on a spare wick. It fizzes if you look at it.", model: { shape: "gem", color: "#ffcf3f", accent: "#e8d6a8" } },
  ],
  unlocks: [{ id: "galaxy-gold", name: "A Gold Lighthouse", blurb: "Wick's lamp burns gold now.", model: { shape: "orb", color: "#ffcf3f", accent: "#fffdf6" } }],
  places: [{ id: GALAXY_PLACES.wick, world: "galaxy" }],
  uses: [
    ...pair("galaxy-wick", "sky-grit", { world: "galaxy", makes: "galaxy-sparkler" }),
    { item: "galaxy-sparkler", place: GALAXY_PLACES.wick, unlock: "galaxy-gold" },
  ],
};

let registered = false;

export function registerGalaxy(target: { register(defs: Defs): void }) {
  if (registered) return;
  registered = true;
  target.register(galaxy);
}
