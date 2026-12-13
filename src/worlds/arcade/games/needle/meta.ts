import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "needle",
  title: "Needle",
  unit: "points",
  accent: palette.lagoon,
  legend: {
    goal: "Stop the swinging needle inside the gold gap. Three misses and you're out.",
    keys: [{ input: ["space", "z"], does: "stop the needle" }],
    touch: [{ input: ["tap"], does: "stop" }],
  },
};

export default meta;
