import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "reel-snap",
  title: "Reel Snap",
  unit: "coins",
  accent: palette.portal,
  legend: {
    goal: "Stop the reels one by one to line up pictures.",
    keys: [{ input: ["space", "enter"], does: "spin, then stop each reel" }],
    touch: [{ input: ["tap"], does: "spin or stop" }],
  },
};

export default meta;
