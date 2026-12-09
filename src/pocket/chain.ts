import type { Defs, ItemDef, PlaceDef, Recipe, Use } from "./types";

const items: ItemDef[] = [
  { id: "lint", name: "Pocket Lint", blurb: "Every pocket has some. This one is faintly warm.", model: "lint" },
  { id: "moon-dust", name: "Moon Dust", blurb: "Fine, grey and clingy. Smells like spent fireworks.", model: "moon-dust" },
  { id: "hammer", name: "Rock Hammer", blurb: "Heavy enough to prove a point.", model: "hammer" },
  { id: "chart-left", name: "Star Chart, Left Half", blurb: "Half a sky. The tear runs right through a constellation.", model: "chart-left" },
  { id: "chart-right", name: "Star Chart, Right Half", blurb: "One star is circled twice. There is nothing in the circle.", model: "chart-right" },
  { id: "token", name: "Holey Token", blurb: "The middle has been drilled out. Legal tender nowhere on Earth.", model: "token" },
  { id: "feather", name: "Lab Feather", blurb: "Falls slowly. Somebody keeps writing that down.", model: "feather" },
  { id: "watch", name: "Stopped Watch", blurb: "Stopped when the lights went out. Right twice a day, wrong ever since.", model: "watch" },
  { id: "ice", name: "Vending Machine Ice", blurb: "The machine was out of everything else.", model: "ice" },
  { id: "comet", name: "Pocket Comet", blurb: "A dirty snowball, which is all a comet ever is. It wants a big dark sky.", model: "comet" },
  { id: "drop-kit", name: "Feather and Hammer", blurb: "Tied together for a fair race. Air keeps cheating.", model: "drop-kit" },
  { id: "chart", name: "Star Chart", blurb: "A whole sky again. Something is missing from it, on purpose.", model: "chart" },
  { id: "proof", name: "Proof of Gravity", blurb: "Signed by a feather and a hammer. It was a tie.", model: "proof" },
  { id: "comet-tail", name: "Comet Tail", blurb: "Left behind in a sky full of commits. Still warm, mostly light.", model: "comet-tail" },
  { id: "running-watch", name: "Backwards Watch", blurb: "Ticking again, the wrong way. Time, more or less.", model: "running-watch" },
  { id: "bent-light", name: "Bent Light", blurb: "Gravity leaned on it. Now it goes around corners.", model: "bent-light" },
  { id: "spacetime", name: "Folded Spacetime", blurb: "Pocket sized. Unfold only where something is missing.", model: "spacetime" },
  { id: "duster", name: "Star Duster", blurb: "Lint on one end, feather on the other. For delicate skies.", model: "duster" },
];

const unlocks: ItemDef[] = [
  { id: "polished-sky", name: "Polished Sky", blurb: "Every commit is a little shinier now. Nobody will notice.", model: "polished-sky" },
  { id: "pocket-universe", name: "A Pocket Universe", blurb: "It was bigger on the inside the whole time.", model: "pocket-universe" },
  { id: "all-the-way-down", name: "Pockets All the Way Down", blurb: "The universe in the pocket has a pocket in it.", model: "all-the-way-down" },
];

export const PLACES = {
  vending: "station:vending",
  versionDoor: "vault:version-door",
  missingStar: "projects:missing-star",
} as const;

const places: PlaceDef[] = [
  { id: PLACES.vending, world: "station" },
  { id: PLACES.versionDoor, world: "vault" },
  { id: PLACES.missingStar, world: "projects" },
];

const recipes: Recipe[] = [
  { a: "moon-dust", b: "ice", makes: "comet" },
  { a: "feather", b: "hammer", makes: "drop-kit" },
  { a: "chart-left", b: "chart-right", makes: "chart" },
  { a: "comet-tail", b: "proof", makes: "bent-light" },
  { a: "bent-light", b: "running-watch", makes: "spacetime" },
  { a: "lint", b: "feather", makes: "duster" },
  { a: "lint", b: "ice", hint: "Wrong dust. This dust came out of a pocket." },
  { a: "lint", b: "moon-dust", hint: "Two kinds of dust. Neither is impressed." },
  { a: "lint", b: "token", hint: "The lint fits through the hole. Nothing happens. Satisfying, though." },
  { a: "hammer", b: "watch", hint: "It is already broken, in a more interesting way." },
  { a: "hammer", b: "ice", hint: "Smaller ice. Not the point." },
  { a: "spacetime", b: "chart", hint: "It needs room to unfold. Out there, not in here." },
];

export const DELAYS = { vend: 900, drop: 2200, streak: 2600, wind: 1200, polish: 2000, unfold: 1500 } as const;

const uses: Use[] = [
  { item: "token", place: PLACES.vending, makes: "ice", delay: DELAYS.vend },
  { item: "drop-kit", world: "moon", makes: "proof", delay: DELAYS.drop },
  { item: "drop-kit", world: "lab", hint: "The hammer wins. Air again." },
  { item: "feather", world: "moon", hint: "It drifts down, and nothing races it." },
  { item: "ice", world: "moon", hint: "It sublimates a little. Nervous." },
  { item: "comet", world: "projects", makes: "comet-tail", delay: DELAYS.streak },
  { item: "comet", world: "vault", hint: "Too much ceiling." },
  { item: "watch", place: PLACES.versionDoor, makes: "running-watch", delay: DELAYS.wind },
  { item: "duster", world: "projects", unlock: "polished-sky", delay: DELAYS.polish },
  { item: "spacetime", world: "projects", hint: "It shivers. Whatever is missing is up here somewhere." },
  { item: "spacetime", place: PLACES.missingStar, with: "chart", unlock: "pocket-universe", delay: DELAYS.unfold },
];

export interface Find {
  item: string;
  world: string;
  how: string;
}

export const FINDS: Find[] = [
  { item: "lint", world: "any", how: "Shake the closed pouch hard" },
  { item: "moon-dust", world: "moon", how: "Scoop it from the far side crater" },
  { item: "hammer", world: "vault", how: "Pick it up from the crate in the archive" },
  { item: "chart-left", world: "vault", how: "Peel it off the archive column" },
  { item: "token", world: "arcade", how: "Press the high score board after setting any best" },
  { item: "feather", world: "lab", how: "Catch it in the lab" },
  { item: "watch", world: "station", how: "Take it from the station's dead clock" },
  { item: "chart-right", world: "station", how: "Pull it from the navigation console" },
];

export const PAYOFF = "pocket-universe";
export const DEEPER = "all-the-way-down";

export const chain: Defs = { items, unlocks, places, recipes, uses };

export const TOTAL = items.length + unlocks.length;
