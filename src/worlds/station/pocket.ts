import { pocket, type Defs } from "../../pocket";
import { pair } from "../../pocket/rules";

export const WORLD = "station";

export const ITEM = {
  fuse: "station-fuse",
  ration: "station-ration",
  pearl: "station-pearl",
  finder: "station-finder",
  star: "station-star",
  sticker: "station-sticker",
  moon: "station-pocket-moon",
  glowbulb: "station-glowbulb",
} as const;

export const UNLOCK = {
  crawlspace: "station-crawlspace",
  relief: "station-relief",
  uv: "station-uv",
  cell: "station-cell",
  locker: "station-locker",
  fed: "station-fed",
  orbit: "station-orbit",
  tinker: "station-tinker",
} as const;

export const PLACE = {
  fuse: "station-fuse-socket",
  lodger: "station-lodger",
  telescope: "station-telescope",
  cube: "station-orientation-room",
  robot: "station-robot",
} as const;

export const STATION_DEFS: Defs = {
  items: [
    { id: ITEM.fuse, name: "Spare fuse", blurb: "Ceramic and warm. Someone taped it behind a panel, next to a note that says not to.", model: { shape: "box", color: "#f3f2ee", accent: "#ffcf3f" } },
    { id: ITEM.ration, name: "Ration bar", blurb: "Flavour: Orbit. Half eaten, and not by a person.", model: { shape: "box", color: "#ff4d6d", accent: "#fff5dc" } },
    { id: ITEM.pearl, name: "Moon pearl", blurb: "The lodger made it out of a ration bar. It glows when nobody is looking.", model: { shape: "orb", color: "#fff1c9", accent: "#a8f0dd" } },
    { id: ITEM.finder, name: "Star finder", blurb: "A punched card for the telescope. Every hole has a star behind it, except one.", model: { shape: "disc", color: "#e9dcb4", accent: "#1a2138" } },
    { id: ITEM.star, name: "Gold star", blurb: "Caught in the telescope, right where the card had a hole and the sky had nothing.", model: { shape: "shard", color: "#ffcf3f", accent: "#fff5dc" } },
    { id: ITEM.sticker, name: "Dizzy sticker", blurb: "Awarded for standing on every side of the same room.", model: { shape: "disc", color: "#a26bff", accent: "#7fe283" } },
    { id: ITEM.moon, name: "Pocket moon", blurb: "A pearl with a star stuck in it. It pulls on things, gently.", model: { shape: "orb", color: "#fff1c9", accent: "#ffcf3f" } },
    { id: ITEM.glowbulb, name: "Glowbulb", blurb: "Grown, not made. The grow locker plant only fruits under the forbidden purple light.", model: { shape: "orb", color: "#7fffd0", accent: "#58c26a" } },
  ],
  unlocks: [
    { id: UNLOCK.crawlspace, name: "The crawlspace", blurb: "A loose panel in the spine hides a duct and somebody's nook.", model: { shape: "box", color: "#8f7a6a" } },
    { id: UNLOCK.relief, name: "Pop!", blurb: "Overfilled the airlock until the relief valve gave up.", model: { shape: "ring", color: "#ff4d6d" } },
    { id: UNLOCK.uv, name: "The DO NOT breaker", blurb: "A spare fuse brings the forbidden circuit to life.", model: { shape: "gem", color: "#d96bff" } },
    { id: UNLOCK.cell, name: "Full power", blurb: "Cracked a crate in zero g and fed the reactor a fresh cell.", model: { shape: "box", color: "#2fc6b3" } },
    { id: UNLOCK.locker, name: "The locker", blurb: "Read the code off a ceiling by standing on it.", model: { shape: "box", color: "#ffcf3f" } },
    { id: UNLOCK.fed, name: "The lodger", blurb: "Fed the station's only resident.", model: { shape: "orb", color: "#a8f0dd" } },
    { id: UNLOCK.orbit, name: "Orbit", blurb: "Walked all the way around a moon the size of a pearl.", model: { shape: "orb", color: "#fff1c9" } },
    { id: UNLOCK.tinker, name: "Tinker", blurb: "Found a robot's arm, wheel and antenna, and gave it a glowing eye.", model: { shape: "box", color: "#ffcf3f", accent: "#7fffd0" } },
  ],
  places: Object.values(PLACE).map((id) => ({ id, world: WORLD })),
  uses: [
    ...pair(ITEM.pearl, ITEM.star, { world: WORLD, makes: ITEM.moon, delay: 1200 }),
    { item: ITEM.fuse, world: WORLD, place: PLACE.fuse, unlock: UNLOCK.uv, delay: 250 },
    { item: ITEM.ration, world: WORLD, place: PLACE.lodger, unlock: UNLOCK.fed, delay: 1400 },
    { item: ITEM.finder, world: WORLD, place: PLACE.telescope, makes: ITEM.star, keep: true, delay: 1800 },
    { item: ITEM.moon, world: WORLD, place: PLACE.cube, unlock: UNLOCK.orbit, keep: true, delay: 400 },
    { item: ITEM.glowbulb, world: WORLD, place: PLACE.robot, unlock: UNLOCK.tinker, delay: 900 },
  ],
};

pocket.register(STATION_DEFS);
