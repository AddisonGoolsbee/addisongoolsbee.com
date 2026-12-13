import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "caromite",
  title: "Caromite",
  unit: "points",
  accent: palette.lagoon,
  legend: {
    goal: "Wreck every enemy tank in the arena. Shells bounce off walls.",
    keys: [
      { input: ["arrows", "wasd"], does: "drive" },
      { input: ["mouse"], does: "aim" },
      { input: ["click", "space"], does: "fire" },
      { input: ["x", "shift"], does: "lay a mine" },
    ],
    touch: [
      { input: ["stick"], does: "drive" },
      { input: ["drag"], does: "aim and fire" },
      { input: ["button:mine"], does: "lay a mine" },
    ],
  },
};

export default meta;
