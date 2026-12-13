import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "backbeat",
  title: "Backbeat",
  unit: "points",
  accent: palette.crystal,
  legend: {
    goal: "Hit each note as it crosses the line, in time with the song.",
    keys: [{ input: ["key:D", "key:F", "key:J", "key:K"], does: "the four lanes" }, { input: ["arrows"], does: "the four lanes" }],
    touch: [{ input: ["tap"], does: "tap a lane" }],
  },
};

export default meta;
