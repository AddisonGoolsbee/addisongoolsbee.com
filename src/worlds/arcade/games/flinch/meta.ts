import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "flinch",
  title: "Flinch",
  unit: "points",
  accent: palette.gold,
  legend: {
    goal: "Shoot whoever draws under the gold flare. Bluffs and red flares: hold.",
    keys: [
      { input: ["arrows", "wasd"], does: "shoot that way" },
      { input: ["space"], does: "start" },
    ],
    touch: [{ input: ["tap"], does: "shoot that side" }],
  },
};

export default meta;
