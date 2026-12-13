import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "snake",
  title: "Snake",
  unit: "points",
  accent: "#2fc6b3",
  frame: "/arcade-games/snake/index.html",
  legend: {
    goal: "Eat and grow. Do not hit a wall or yourself.",
    keys: [{ input: ["arrows"], does: "turn" }],
    touch: [{ input: ["swipe"], does: "turn" }],
  },
};

export default meta;
