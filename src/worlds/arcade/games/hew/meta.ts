import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "hew",
  title: "Hew",
  unit: "chops",
  accent: palette.go,
  legend: {
    goal: "Chop the trunk from either side. Dodge the branches, beat the clock.",
    keys: [{ input: ["left-right"], does: "chop left or right" }, { input: ["key:A", "key:D"], does: "chop left or right" }],
    touch: [{ input: ["tap"], does: "tap a side to chop" }],
  },
};

export default meta;
