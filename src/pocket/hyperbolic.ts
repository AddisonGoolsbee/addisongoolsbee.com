import { pocket } from ".";
import { pair } from "./rules";
import type { Defs } from "./types";

export const HYPER_ITEM = {
  sock: "hyper-sock",
  parallels: "hyper-parallels",
  point: "hyper-point",
  saddle: "hyper-saddle",
  world: "sphere-world",
  flat: "sphere-flat",
} as const;

export const HYPER_UNLOCK = {
  five: "hyper-five",
  behind: "hyper-behind",
  long: "hyper-long",
  three: "sphere-three",
  round: "sphere-round",
} as const;

const I = HYPER_ITEM;
const U = HYPER_UNLOCK;

export const hyperbolic: Defs = {
  items: [
    { id: I.sock, name: "The Other Sock", blurb: "Every Tuesday one goes missing. This is where they go. It is a long walk back.", model: { shape: "box", color: "#ff4d6d", accent: "#fff5dc" } },
    { id: I.parallels, name: "Two Parallels", blurb: "They set off a hand apart and neither one ever turned.", model: { shape: "shard", color: "#6fe9ff", accent: "#1d9a8f" } },
    { id: I.point, name: "Vanishing Point", blurb: "Lines were supposed to meet up here. None came.", model: { shape: "gem", color: "#ffcf3f", accent: "#fff5dc" } },
    { id: I.saddle, name: "A Saddle of Space", blurb: "Parallels that never meet, not even at the vanishing point. Out there the ground curves like a saddle, all the way out.", model: { shape: "disc", color: "#a26bff", accent: "#6fe9ff" } },
    { id: I.world, name: "A Small World", blurb: "Up on the deck over the start of the ramp. You get there by walking away from it.", model: { shape: "gem", color: "#6fe9ff", accent: "#ffcf3f" } },
    { id: I.flat, name: "Flat Ground", blurb: "A saddle one way, a ball the other. Split the difference and you get the lost and found.", model: { shape: "disc", color: "#fff5dc", accent: "#303f6f" } },
  ],
  unlocks: [
    { id: U.five, name: "Five Right Angles", blurb: "Walked once round a corner with five right angles at it.", model: { shape: "shard", color: "#fff5dc", accent: "#ffcf3f" } },
    { id: U.long, name: "The Long Way Round", blurb: "Walked all the way round the outside of a hall three rooms across. Forty-eight rooms. Straight through is three.", model: { shape: "ring", color: "#1d9a8f", accent: "#ffcf3f" } },
    { id: U.behind, name: "Behind the Door", blurb: "Went four rooms round one post and came out behind the door you came in by.", model: { shape: "box", color: "#5e33a8", accent: "#ffcf3f" } },
    { id: U.three, name: "Three Right Angles", blurb: "Three squares meet at that post. Round it and you're back, a quarter turn out.", model: { shape: "shard", color: "#ff4d6d", accent: "#fff5dc" } },
    { id: U.round, name: "All the Way Round", blurb: "Went dead straight and walked back in from behind. Four rooms.", model: { shape: "ring", color: "#ff4d6d", accent: "#ffcf3f" } },
  ],
  uses: [
    ...pair(I.parallels, I.point, { world: "lost", makes: I.saddle, delay: 1200 }),
    ...pair(I.saddle, I.world, { world: "lost", makes: I.flat, delay: 1200 }),
  ],
};

let registered = false;

export function registerHyperbolic() {
  if (registered) return;
  registered = true;
  pocket.register(hyperbolic);
}
