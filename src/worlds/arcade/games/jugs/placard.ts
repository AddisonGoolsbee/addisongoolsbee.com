import { pick, type Rand } from "./rng";
import type { Features } from "./structure";

export type Mood =
  | "orbit"
  | "minimal"
  | "ruin"
  | "collapse"
  | "gilded"
  | "heavy"
  | "cantilever"
  | "corner"
  | "inverted"
  | "bridge"
  | "tall"
  | "unmoved"
  | "modest";

export interface Outcome {
  features: Features;
  placed: number;
  before: number;
  after: number;
}

export interface Placard {
  mood: Mood;
  title: string;
  medium: string;
  critic: string;
}

export const CEILING_CM = 320;

const TITLES: Record<Mood, string[]> = {
  orbit: ["Gallery Ceiling, Optional", "The Piece Has Left the Building", "Low Earth Hydration"],
  minimal: ["Jug", "One (After Much Deliberation)", "Less, Wetter"],
  ruin: ["Still Life, Formerly", "Puddle Study No. {n}", "Everything Returns to the Floor", "{gallons} Gallons, Briefly"],
  collapse: ["What the Wind Wanted", "Partial Agreement with Gravity", "Study After a Fall", "Half a Tower, Fully Committed"],
  gilded: ["Crown for a Water Cooler", "The Gold Standard", "Gilded Hydration"],
  heavy: ["Abundance on Nothing", "Full of Itself", "The Weight of Having Plenty"],
  cantilever: ["Reaching for the Exit", "Overhang No. {n}", "Lean In, Lean Out"],
  corner: ["On One Point", "Balance, Tentatively", "The Corner Office"],
  inverted: ["Upside, Down", "Pour Decision", "Head First into Plastic"],
  bridge: ["Arch for Nobody", "Small Bridge over Dry Land", "Span No. {n}"],
  tall: ["Tower for an Absent Cooler", "{gallons} Gallons toward the Ceiling", "Ascension, Unfiltered", "Municipal Spire"],
  unmoved: ["Weather Report: Unbothered", "Calm in Blue", "Draft Excluder"],
  modest: ["Untitled (Hydration No. {n})", "Composition in Blue Plastic", "Stack, Municipal", "Quiet Reservoir"],
};

const CRITICS: Record<Mood, string[]> = {
  orbit: ["It has outgrown the room. They do that.", "The ceiling was a suggestion, and the artist declined it."],
  minimal: ["The artist trusted us with one jug. Bold.", "A single jug, standing there, being a jug. I wept a little."],
  ruin: [
    "The piece made a strong argument for the floor, and won.",
    "Gravity was consulted. Gravity had notes.",
    "I preferred it standing. Most of us did.",
    "The puddle is doing a lot of the work here.",
  ],
  collapse: [
    "A bold meditation on impermanence, delivered quickly.",
    "Half of it believed in the vision.",
    "The wind edited this piece, and the wind was right.",
  ],
  gilded: ["The gold cap is a lot. That is the point.", "Finally, a jug that knows its worth."],
  heavy: ["Full over empty. We have all been there.", "Abundance balanced on nothing. Very of the moment."],
  cantilever: [
    "The overhang is either brave or a cry for help.",
    "It leans out over the edge like it has somewhere to be.",
  ],
  corner: ["It rests on a single point, much like my patience.", "Balanced on a corner, out of spite."],
  inverted: ["Turning the jug over changes nothing, and yet.", "Upside down, which is how I left the opening."],
  bridge: ["An arch with nothing to cross. Honest work.", "Structurally a bridge, spiritually a shrug."],
  tall: [
    "Ambitious, vertical, faintly damp.",
    "Tall in the way a rumor is tall.",
    "It asks what a jug could be if it simply refused to stop.",
  ],
  unmoved: ["The wind came. The jugs did not care.", "Stable to the point of rudeness."],
  modest: [
    "Modest. Hydrating. Within code.",
    "A quiet piece for a quiet room. Please do not drink it.",
    "It is exactly as many jugs as it is.",
  ],
};

const MEDIUM: Record<Mood, string> = {
  orbit: "the night sky",
  minimal: "patience",
  ruin: "regret",
  collapse: "wind",
  gilded: "gold leaf, allegedly",
  heavy: "hubris",
  cantilever: "nerve",
  corner: "faith",
  inverted: "plumbing",
  bridge: "optimism",
  tall: "ambition",
  unmoved: "stubbornness",
  modest: "restraint",
};

export function moodOf({ features: f, placed, before, after }: Outcome): Mood {
  if (placed > 0 && f.standing === 0) return "ruin";
  if (f.heightCm >= CEILING_CM) return "orbit";
  if (placed === 1 && f.standing === 1) return "minimal";
  if (before - after >= Math.max(2, Math.ceil(before / 2))) return "collapse";
  if (f.gildedTop) return "gilded";
  if (f.heavyOverLight > 0) return "heavy";
  if (f.cantilevers.length > 0) return "cantilever";
  if (f.corners > 0) return "corner";
  if (f.inverted > 0) return "inverted";
  if (f.bridges > 0) return "bridge";
  if (f.heightCm >= 150) return "tall";
  if (before >= 3 && after >= before) return "unmoved";
  return "modest";
}

export function placard(outcome: Outcome, rand: Rand, piece: number): Placard {
  const mood = moodOf(outcome);
  const title = pick(rand, TITLES[mood])
    .replace("{n}", String(piece))
    .replace("{gallons}", String(Math.max(5, outcome.placed * 5)));
  return {
    mood,
    title,
    medium: `Five gallon jugs, tap water and ${MEDIUM[mood]}`,
    critic: pick(rand, CRITICS[mood]),
  };
}
