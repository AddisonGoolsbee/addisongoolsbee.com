import { palette } from "../../palette";
import { pocket, type Defs } from "../../pocket";
import type { Seat } from "./scene";

export const LAYER = {
  outside: "projects-outside",
  inside: "projects-inside-a-project",
  going: "projects-keeps-going",
  loop: "projects-strange-loop",
} as const;

export const LOOP = 4;

export const LAYER_DEFS: Defs = {
  unlocks: [
    { id: LAYER.outside, name: "Outside", blurb: "Climbed out of the top of the world. It was hanging on a wall.", model: { shape: "orb", color: palette.dusk, accent: palette.gold } },
    { id: LAYER.inside, name: "A Project Inside a Project", blurb: "The whole sky of projects was one picture in a bigger sky of the same projects.", model: { shape: "box", color: palette.turquoise, accent: palette.starlight } },
    { id: LAYER.going, name: "It Keeps Going", blurb: "And that sky was one picture in a bigger one again.", model: { shape: "gem", color: palette.lagoon, accent: palette.seafoam } },
    { id: LAYER.loop, name: "Strange Loop", blurb: "Far enough out, it was sitting in the gap where a star should be, back in the first sky.", model: { shape: "ring", color: palette.gold, accent: palette.starlight } },
  ],
};

pocket.register(LAYER_DEFS);

export const parentSeat = (depth: number): Seat => (depth === LOOP - 1 ? "gap" : "home");

export const childSeat = (depth: number, looped: boolean): Seat | null => (depth > 0 ? "home" : looped ? "gap" : null);

export const nextDepth = (depth: number) => (depth + 1) % LOOP;

export const arrivalFind = (depth: number) => (depth === 1 ? LAYER.inside : depth === 2 ? LAYER.going : depth === 0 ? LAYER.loop : null);
