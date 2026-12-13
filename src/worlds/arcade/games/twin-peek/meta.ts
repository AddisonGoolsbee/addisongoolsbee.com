import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "twin-peek",
  title: "Twin Peek",
  unit: "coins",
  accent: palette.crystal,
  legend: {
    goal: "Find every matching pair before you run out of misses.",
    keys: [{ input: ["click"], does: "turn a card" }, { input: ["space", "enter"], does: "start" }],
    touch: [{ input: ["tap"], does: "turn a card" }],
  },
};

export default meta;
