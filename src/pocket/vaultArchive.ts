import { pocket } from ".";
import type { Defs } from "./types";

export const TUBE_PLACE = "vault:tube";
export const TUBE_TRIP = 3000;

export const vaultArchive: Defs = {
  items: [
    {
      id: "express-capsule",
      name: "Express Capsule",
      blurb: "Came back down the tube with your lint still inside and a receipt that says THANK YOU in capitals.",
      model: { shape: "box", color: "#ffcf3f", accent: "#ff4d6d" },
    },
    {
      id: "lamplight",
      name: "Bottled Lamplight",
      blurb: "Every version of the site, lit at once and kept in a jar. Warm to the touch.",
      model: { shape: "orb", color: "#ffd98a", accent: "#fff5dc" },
    },
  ],
  places: [{ id: TUBE_PLACE, world: "vault" }],
  uses: [
    { item: "lint", place: TUBE_PLACE, makes: "express-capsule", keep: true, delay: TUBE_TRIP },
    { item: "hammer", place: TUBE_PLACE, hint: "The capsule comes back with the hammer still in it. Too heavy for the post.", delay: TUBE_TRIP },
    { item: "comet", place: TUBE_PLACE, hint: "Upstairs sends the comet back. Not enough sky up there either.", delay: TUBE_TRIP },
    { item: "express-capsule", place: TUBE_PLACE, hint: "Return to sender. It was already returned.", delay: TUBE_TRIP },
  ],
  recipes: [
    { a: "express-capsule", b: "lamplight", hint: "The lamplight fits in the capsule. Upstairs would love this, but it's yours." },
  ],
};

pocket.register(vaultArchive);
