import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "liftoff",
  title: "Liftoff",
  unit: "heats",
  accent: palette.berry,
  legend: {
    goal: "Pump the rocket faster than your rival. Alternate the two keys.",
    keys: [{ input: ["arrows"], does: "left then right" }, { input: ["z", "x"], does: "left then right" }],
    touch: [{ input: ["tap"], does: "left half then right half" }],
  },
};

export default meta;
