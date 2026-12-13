import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "minesweeper",
  title: "Minesweeper",
  unit: "seconds",
  order: "low",
  accent: "#ff4d6d",
  legend: {
    goal: "Open every safe square. Numbers count the mines next door.",
    keys: [
      { input: ["arrows", "wasd"], does: "move" },
      { input: ["space", "z"], does: "open" },
      { input: ["x"], does: "flag" },
      { input: ["click"], does: "open or clear" },
      { input: ["right-click"], does: "flag" },
    ],
    touch: [
      { input: ["tap"], does: "open or clear" },
      { input: ["hold"], does: "flag" },
      { input: ["button:⚑"], does: "flag mode" },
    ],
  },
};

export default meta;
