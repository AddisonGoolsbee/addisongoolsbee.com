import { pocket } from ".";
import { pair } from "./rules";
import type { Defs } from "./types";

export const PLACES_ITEM = {
  drop: "inside-drop",
  coin: "inside-coin",
  rainbow: "inside-rainbow",
  firefly: "desk-firefly",
  star: "desk-star",
  time: "lost-time",
} as const;

export const PLACES_UNLOCK = {
  fellUp: "inside-fell-up",
  edit: "desk-edit",
  mug: "desk-mug",
  returned: "lost-returned",
  bigger: "lost-bigger",
  arc: "lost-arc",
} as const;

export const PLACES_PLACE = {
  edge: "lost:edge",
} as const;

export const PLACES_DELAY = { star: 2600, arc: 2200 } as const;

const I = PLACES_ITEM;
const U = PLACES_UNLOCK;

export const places: Defs = {
  items: [
    { id: I.drop, name: "A Drop That Never Fell", blurb: "Found on the one line in a spinning jug where nothing weighs anything.", model: { shape: "orb", color: "#6fe9ff", accent: "#fffdf6" } },
    { id: I.coin, name: "Wishing Coin", blurb: "Somebody dropped it in the jug for luck. From in there it looked like a manhole cover.", model: { shape: "disc", color: "#d9a35b", accent: "#fff1c9" } },
    { id: I.rainbow, name: "Pocket Rainbow", blurb: "A drop that never fell, lit by every version at once.", model: { shape: "ring", color: "#ff4d6d", accent: "#6fe9ff" } },
    { id: I.firefly, name: "Firefly", blurb: "It was never dead. It was waiting for somebody to turn the lamp off.", model: { shape: "orb", color: "#d7ff6b", accent: "#3a3320" } },
    { id: I.star, name: "Homemade Star", blurb: "A firefly wrapped in a scrap of night. It hums.", model: { shape: "shard", color: "#fff5a8", accent: "#a26bff" } },
    { id: I.time, name: "Lost Time", blurb: "Every minute anybody ever wished they had back, in one jar. Heavier than it looks.", model: { shape: "gem", color: "#e9dcb4", accent: "#6fe9ff" } },
  ],
  unlocks: [
    { id: U.fellUp, name: "Fell Up", blurb: "Rode a bubble to the middle of a spinning jug and landed on the sky.", model: { shape: "orb", color: "#a8f0dd" } },
    { id: U.edit, name: "Edit Mode", blurb: "Dragged a slider on a giant's screen and the desk felt it.", model: { shape: "box", color: "#2fc6b3", accent: "#ffcf3f" } },
    { id: U.mug, name: "Coffee Break", blurb: "Jumped into a giant's coffee. It had gone cold hours ago.", model: { shape: "disc", color: "#6b4a2e", accent: "#fff5dc" } },
    { id: U.returned, name: "Return to Sender", blurb: "Threw something off the end of the universe. It came back with a tag on.", model: { shape: "box", color: "#e9dcb4", accent: "#ff4d6d" } },
    { id: U.bigger, name: "A Slightly Bigger Universe", blurb: "Hung a homemade star past the end. The end moved back to make room.", model: { shape: "shard", color: "#fff5a8" } },
    { id: U.arc, name: "Over the Edge", blurb: "A rainbow now stands where the universe stops. Nobody asked it to.", model: { shape: "ring", color: "#ff4d6d", accent: "#7fe283" } },
  ],
  places: [{ id: PLACES_PLACE.edge, world: "lost" }],
  uses: [
    ...pair(I.drop, "lamplight", { world: "inside", makes: I.rainbow, delay: PLACES_DELAY.arc }, ["lamplight"]),
    ...pair(I.firefly, "sky-night", { world: "desk", makes: I.star, delay: PLACES_DELAY.star }),
    { item: I.star, place: PLACES_PLACE.edge, unlock: U.bigger, delay: PLACES_DELAY.star },
    { item: I.rainbow, place: PLACES_PLACE.edge, unlock: U.arc, delay: PLACES_DELAY.arc },
    { item: I.time, world: "inside", hint: "The jug spins a little slower for a moment, then remembers itself." },
  ],
};

let registered = false;

export function registerPlaces() {
  if (registered) return;
  registered = true;
  pocket.register(places);
}
