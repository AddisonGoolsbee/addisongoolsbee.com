import { palette } from "../../palette";
import { pocket, type Defs } from "../../pocket";
import type { Seat } from "./scene";

export const LAYER = {
  outside: "projects-outside",
  inside: "projects-inside-a-project",
  going: "projects-keeps-going",
  loop: "projects-strange-loop",
} as const;

export const LAYER_DEFS: Defs = {
  unlocks: [
    { id: LAYER.outside, name: "Outside", blurb: "Climbed out of the top of the world. Outside, it is a small ball of projects in the dark.", model: { shape: "orb", color: palette.dusk, accent: palette.gold } },
    { id: LAYER.loop, name: "Strange Loop", blurb: "Far enough out, it was sitting in the gap where a star should be, back in the first sky.", model: { shape: "ring", color: palette.gold, accent: palette.starlight } },
    { id: LAYER.inside, name: "A Project Inside a Project", blurb: "Fell into the little ball in the gap and came out in the same sky. The whole sky of projects sits inside itself.", model: { shape: "box", color: palette.turquoise, accent: palette.starlight } },
    { id: LAYER.going, name: "It Keeps Going", blurb: "Out and away again, and back through the same gap. It never stops.", model: { shape: "gem", color: palette.lagoon, accent: palette.seafoam } },
  ],
};

pocket.register(LAYER_DEFS);

export const PARENT: Seat = "gap";

export const childSeat = (looped: boolean): Seat | null => (looped ? "gap" : null);

export const arrivalFind = (loops: number) => (loops === 1 ? LAYER.loop : loops === 2 ? LAYER.going : null);
