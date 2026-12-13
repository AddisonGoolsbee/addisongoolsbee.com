import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "ice-puzzle",
  title: "Ice Puzzle",
  accent: "#a8f0dd",
  frame: "/arcade-games/ice-puzzle/index.html",
  optional: true,
  legend: {
    goal: "Slide across the ice to the exit.",
    keys: [{ input: ["arrows"], does: "slide" }],
    touch: [{ input: ["swipe"], does: "slide" }],
  },
};

export default meta;
