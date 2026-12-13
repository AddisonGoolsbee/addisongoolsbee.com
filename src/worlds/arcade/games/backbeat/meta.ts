import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "backbeat",
  title: "Backbeat",
  unit: "points",
  accent: palette.crystal,
  legend: {
    goal: "Hit each gem as it crosses the line. Extra presses cost you.",
    keys: [
      { input: ["key:D", "key:F", "key:J", "key:K"], does: "the four lanes" },
      { input: ["arrows"], does: "lanes, pick a song" },
      { input: ["space"], does: "play the song" },
    ],
    touch: [{ input: ["tap"], does: "tap a lane" }],
  },
};

export default meta;
