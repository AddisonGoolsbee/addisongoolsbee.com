import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "echo",
  title: "Echo",
  unit: "notes",
  accent: palette.plum,
  legend: {
    goal: "Listen to the bells, then sing the same phrase back.",
    keys: [{ input: ["arrows"], does: "left or right bell" }, { input: ["key:F", "key:J"], does: "left or right bell" }],
    touch: [{ input: ["tap"], does: "tap a bell" }],
  },
};

export default meta;
