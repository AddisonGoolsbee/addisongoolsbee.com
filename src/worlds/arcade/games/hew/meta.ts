import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "hew",
  title: "Hew",
  unit: "chops",
  accent: palette.go,
  legend: {
    goal: "Chop from either side, dodge the branches, beat the clock. Three hearts.",
    keys: [{ input: ["left-right"], does: "chop left or right" }, { input: ["key:A", "key:D"], does: "chop left or right" }],
    touch: [{ input: ["tap"], does: "tap a side to chop" }],
  },
};

export default meta;
