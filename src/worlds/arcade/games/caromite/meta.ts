import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "caromite",
  title: "Caromite",
  unit: "points",
  accent: palette.lagoon,
  legend: {
    goal: "Shell every enemy tank in the arena. Shots bounce off walls.",
    keys: [{ input: ["wasd", "arrows"], does: "drive" }, { input: ["mouse"], does: "aim" }, { input: ["click", "space"], does: "fire" }, { input: ["key:E", "key:Q", "shift"], does: "lay a mine" }],
    touch: [{ input: ["stick"], does: "drive" }, { input: ["tap"], does: "aim and fire" }, { input: ["button:Mine"], does: "lay a mine" }],
  },
};

export default meta;
