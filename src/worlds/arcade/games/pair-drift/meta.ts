import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "pair-drift",
  title: "Pair Drift",
  unit: "coins",
  accent: palette.lagoon,
  legend: {
    goal: "Clear touching pairs from the grid. Fewer cards left pays more.",
    keys: [{ input: ["click"], does: "pick a card" }, { input: ["space", "enter"], does: "deal" }],
    touch: [{ input: ["tap"], does: "pick a card" }],
  },
};

export default meta;
