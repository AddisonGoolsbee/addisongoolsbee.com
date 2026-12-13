import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "pokemon-quiz",
  title: "Name All 809",
  unit: "named",
  accent: "#8f55e8",
  legend: {
    goal: "Name all 809 in order from #1. Three misses end the run.",
    keys: [{ input: ["enter"], does: "type, then enter" }],
    touch: [{ input: ["tap"], does: "type, then enter" }],
  },
};

export default meta;
