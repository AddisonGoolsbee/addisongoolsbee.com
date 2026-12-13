import type { Spot } from "../catalog";

export const station: Spot[] = [
  {
    id: "station-shelf",
    world: "station",
    name: "On the high shelf in the hub",
    seen: "Anywhere in the hub: a shelf with a yellow rail up by the ceiling, between the cube door and the deck door",
    route: "A dead patch of gravity. The scorched grate beside the shelf has lost its plating; step onto it and you float, drift up to the ceiling and push across onto the shelf",
    find: { name: "Lost Bolt", blurb: "It came off something important. Everything still seems to be holding together without it.", model: { shape: "ring", color: "#a7afc2", accent: "#4b5270" } },
  },
  {
    id: "station-ledge",
    world: "station",
    name: "On the ledge high in the orientation cube",
    seen: "The cube door: a purple ledge near the top of the far wall",
    route: "Fall onto it from the side. Throw a weight at the far wall's plate so that wall becomes the floor, carry a weight round the ledge to stand on the wall above it, then throw it at the floor plate; when down comes back you drop onto the ledge",
    find: { name: "Spirit Level", blurb: "The bubble sits in the middle whichever way you hold it. It has given up having an opinion.", model: { shape: "box", color: "#ffcf3f", accent: "#2fc6b3" } },
  },
];
