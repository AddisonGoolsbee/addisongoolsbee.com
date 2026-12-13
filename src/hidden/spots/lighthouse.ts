import type { Spot } from "../catalog";

export const lighthouse: Spot[] = [
  {
    id: "lighthouse-finial",
    world: "lighthouse",
    name: "Beside the finial on the lantern roof",
    seen: "The jetty and the gallery: the gold ball on top of the roof",
    route: "The ornament is a stair. Three brass lamp brackets stick out of the lantern wall round the side from the gallery, each a hop higher than the last; the top one is a hop from the roof edge",
    find: { name: "Lamp Black", blurb: "Soot from the top of the roof. The light has been burning a long time for nobody to see where it comes from.", model: { shape: "shard", color: "#1b1f33", accent: "#ffcf3f" } },
  },
  {
    id: "lighthouse-shelf",
    world: "lighthouse",
    name: "On the bird shelf on the tower",
    seen: "Walking up the jetty: a wooden shelf high on the tower's right face, with an old buoy on the grass below",
    route: "Move the step. The buoy is too heavy to lift but slides on the wet grass; shove it under the shelf, climb on it and jump",
    find: { name: "Gull Feather", blurb: "Left by a bird who never had any trouble getting up here.", model: { shape: "shard", color: "#f2f4ff", accent: "#7d88b8" } },
  },
];
