import { pocket, type Defs } from "../../pocket";

export const HOST_WORLD = "station";

export const ITEM = {
  seed: "garden-seed",
  lampfruit: "garden-lampfruit",
  nightcap: "garden-nightcap",
  oldseed: "garden-oldseed",
} as const;

export const UNLOCK = {
  hybrid: "garden-hybrid",
  oldwood: "garden-oldwood",
  roof: "garden-roof",
  nest: "garden-nest",
} as const;

export const PLACE = { soil: "garden-soil" } as const;

export const GARDEN_DEFS: Defs = {
  items: [
    { id: ITEM.seed, name: "Seed", blurb: "Picked up off the soil. It remembers both of its parents.", model: { shape: "orb", color: "#8a6a4a", accent: "#7fe283" } },
    { id: ITEM.lampfruit, name: "Lampfruit", blurb: "Warm in the hand. It only lights up when it is dark around it.", model: { shape: "orb", color: "#ff9f43", accent: "#ffcf3f" } },
    { id: ITEM.nightcap, name: "Nightcap", blurb: "It came up where something died while nobody was looking.", model: { shape: "gem", color: "#a26bff", accent: "#fff5dc" } },
    { id: ITEM.oldseed, name: "Old seed", blurb: "Heavy for its size. The tree took three weeks of visits to make it.", model: { shape: "orb", color: "#ffcf3f", accent: "#7a5c3f" } },
  ],
  unlocks: [
    { id: UNLOCK.hybrid, name: "Something new", blurb: "Two plants that grew too close made a third.", model: { shape: "gem", color: "#7fe283", accent: "#ff4d6d" } },
    { id: UNLOCK.oldwood, name: "Oldwood in flower", blurb: "A week of visits, and the tree noticed.", model: { shape: "orb", color: "#f6c1d0", accent: "#58c26a" } },
    { id: UNLOCK.roof, name: "On the glass", blurb: "Stood on top of the greenhouse, outside, looking down at it.", model: { shape: "disc", color: "#a8f0dd" } },
    { id: UNLOCK.nest, name: "The pergola roof", blurb: "Something has been living on top of the pergola.", model: { shape: "box", color: "#b07a4a", accent: "#ffcf3f" } },
  ],
  places: [{ id: PLACE.soil, world: HOST_WORLD }],
  uses: [{ item: ITEM.seed, world: HOST_WORLD, place: PLACE.soil, delay: 200 }],
};

pocket.register(GARDEN_DEFS);
