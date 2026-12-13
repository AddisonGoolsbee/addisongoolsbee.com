import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "needle",
  title: "Needle",
  unit: "points",
  accent: palette.lagoon,
  legend: {
    goal: "Stop the swinging needle inside the gold gap.",
    keys: [{ input: ["space", "enter"], does: "stop" }, { input: ["arrows"], does: "stop" }],
    touch: [{ input: ["tap"], does: "stop" }],
  },
};

export default meta;
