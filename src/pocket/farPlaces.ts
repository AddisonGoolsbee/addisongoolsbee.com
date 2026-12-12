import { pocket } from ".";
import type { Defs } from "./types";

export const FAR = {
  edge: "lighthouse-edge",
  ticket: "ringline-ticket",
  reel: "drivein-reel",
  edgeTicket: "ringline-edge-ticket",
  leviathan: "lighthouse-leviathan",
  gold: "lighthouse-gold",
  answer: "lighthouse-answer",
  cinema: "lighthouse-cinema",
  shortcut: "ringline-shortcut",
  backwards: "ringline-backwards",
  lastStop: "ringline-last-stop",
  before: "drivein-before",
  homecoming: "drivein-homecoming",
} as const;

export const FAR_PLACE = {
  lamp: "lighthouse:lamp",
  cab: "ringline:cab",
} as const;

export const FAR_DELAY = { gold: 900, cinema: 1400, reverse: 900, lastStop: 1200, homecoming: 1800 } as const;

export const farPlaces: Defs = {
  items: [
    { id: FAR.edge, name: "Edge Pebble", blurb: "From the last rock before nothing. One side is flat and perfectly black, as if the map stops there.", model: { shape: "shard", color: "#1a2138", accent: "#e8edff" } },
    { id: FAR.ticket, name: "Loop Ticket", blurb: "Valid for one trip around. Punched so many times it is mostly hole.", model: { shape: "box", color: "#fff5dc", accent: "#ff4d6d" } },
    { id: FAR.reel, name: "Last Reel", blurb: "A film can marked THE END in grease pencil. Whatever is on it was never shown here.", model: { shape: "disc", color: "#b9c0cf", accent: "#ffcf3f" } },
    { id: FAR.edgeTicket, name: "Ticket to the Edge", blurb: "A loop ticket with the edge of the map pressed into it. The loop has an exit now.", model: { shape: "box", color: "#1a2138", accent: "#ffcf3f" } },
  ],
  unlocks: [
    { id: FAR.leviathan, name: "Something Big", blurb: "It was there the whole time, just out of the light. It blinked first.", model: { shape: "orb", color: "#2fc6b3", accent: "#a8f0dd" } },
    { id: FAR.gold, name: "Lamplight", blurb: "Every version of the site, burning in one lamp.", model: { shape: "gem", color: "#ffcf3f" } },
    { id: FAR.answer, name: "Someone Answers", blurb: "Far out past the edge, another light blinked back.", model: { shape: "shard", color: "#ffd98a", accent: "#fff5dc" } },
    { id: FAR.cinema, name: "Feature Presentation", blurb: "The lost reel finally got a screen. The screen is the dark.", model: { shape: "box", color: "#e8edff", accent: "#1a2138" } },
    { id: FAR.shortcut, name: "Shortcut", blurb: "Got off the train, ran over the top of the world and met it on the other side.", model: { shape: "ring", color: "#7fe283" } },
    { id: FAR.backwards, name: "Backwards Express", blurb: "The watch ran backwards, so the train did too.", model: { shape: "ring", color: "#ffcf3f", accent: "#ff4d6d" } },
    { id: FAR.lastStop, name: "The Last Stop", blurb: "The line was a loop until it wasn't.", model: { shape: "ring", color: "#1a2138", accent: "#ffcf3f" } },
    { id: FAR.before, name: "Before You Came", blurb: "Wound the film back past your own arrival. Somebody else was here.", model: { shape: "disc", color: "#a26bff", accent: "#e8edff" } },
    { id: FAR.homecoming, name: "Homecoming", blurb: "Let a small comet go home to a big one.", model: { shape: "orb", color: "#a8f0dd", accent: "#e8edff" } },
  ],
  places: [
    { id: FAR_PLACE.lamp, world: "lighthouse" },
    { id: FAR_PLACE.cab, world: "ringline" },
  ],
  recipes: [
    { a: FAR.edge, b: FAR.ticket, makes: FAR.edgeTicket },
    { a: FAR.edge, b: "chart", hint: "It fits the chart's torn edge exactly. The chart never finished, it just ran out." },
    { a: FAR.edge, b: "moon-dust", hint: "The dust slides off the black side and keeps going." },
    { a: FAR.reel, b: "running-watch", hint: "Rewinding it by hand would take forever. Somewhere there is a crank for that." },
    { a: FAR.reel, b: "lamplight", hint: "Film wants a lamp. A much bigger one." },
    { a: FAR.ticket, b: "token", hint: "The token punches a neat hole. Still one trip around." },
  ],
  uses: [
    { item: "lamplight", place: FAR_PLACE.lamp, unlock: FAR.gold, keep: true, delay: FAR_DELAY.gold },
    { item: FAR.reel, place: FAR_PLACE.lamp, unlock: FAR.cinema, keep: true, delay: FAR_DELAY.cinema },
    { item: "running-watch", place: FAR_PLACE.cab, unlock: FAR.backwards, keep: true, delay: FAR_DELAY.reverse },
    { item: FAR.edgeTicket, place: FAR_PLACE.cab, unlock: FAR.lastStop, delay: FAR_DELAY.lastStop },
    { item: FAR.ticket, place: FAR_PLACE.cab, hint: "Punched again. The train goes round again. That is what loop tickets do." },
    { item: "comet", world: "drive-in", unlock: FAR.homecoming, keep: true, delay: FAR_DELAY.homecoming },
    { item: FAR.reel, world: "drive-in", hint: "The projector here is already busy. It is showing you." },
  ],
};

pocket.register(farPlaces);
