import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "snake",
  title: "Snake",
  unit: "points",
  accent: "#2fc6b3",
  legend: {
    goal: "Eat the gold gems to grow. Walls, rocks and your tail cost a heart.",
    keys: [
      { input: ["arrows", "wasd"], does: "steer" },
      { input: ["space"], does: "play again" },
    ],
    touch: [
      { input: ["swipe"], does: "steer" },
      { input: ["tap"], does: "play again" },
    ],
  },
};

export default meta;
