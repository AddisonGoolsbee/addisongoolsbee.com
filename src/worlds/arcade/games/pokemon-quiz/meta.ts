import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "pokemon-quiz",
  title: "Name All 809",
  unit: "named",
  accent: "#8f55e8",
  legend: {
    goal: "Type all 809 in order from #1. A wrong name costs one of three hearts.",
    keys: [
      { input: ["enter"], does: "check a name" },
      { input: ["click"], does: "hint, costs ♥" },
    ],
    touch: [
      { input: ["tap"], does: "open keyboard" },
      { input: ["button:Hint"], does: "hint, costs ♥" },
    ],
  },
};

export default meta;
