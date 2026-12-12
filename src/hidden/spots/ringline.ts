import type { Spot } from "../catalog";

export const ringline: Spot[] = [
  {
    id: "ringline-stage",
    world: "ringline",
    name: "On the coal stage",
    seen: "From the track or the train on the far side of the rock: a coal stage on stilts beside the rails, its deck well over your head",
    route: "Ride the train. Climb onto the coach roof from a platform, get the train moving, and step across onto the deck as the roof slides past it",
    find: { name: "Lump of Coal", blurb: "Fuel for a train that runs on water. Nobody here knows why it was delivered.", model: { shape: "shard", color: "#2a2f4a", accent: "#ff9a4d" } },
  },
  {
    id: "ringline-drum",
    world: "ringline",
    name: "Inside the turning glass drum",
    seen: "Behind the first platform: two glass walls turning opposite ways around something on a plinth",
    route: "Wait for the doors. Each glass wall has one door and they turn against each other; the doors only line up for a moment twice a lap, on opposite sides. Step through both while they do",
    find: { name: "Still Point", blurb: "The one thing in the drum that was not turning.", model: { shape: "orb", color: "#b8d8ff", accent: "#ffcf3f" } },
  },
];
