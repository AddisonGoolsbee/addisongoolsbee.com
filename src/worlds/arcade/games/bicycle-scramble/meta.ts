import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "bicycle-scramble",
  title: "Bike Scramble",
  accent: "#2fc6b3",
  frame: "/arcade-games/bicycle-scramble/index.html",
  optional: true,
  legend: {
    goal: "Knock the rider off his bicycle.",
    keys: [{ input: ["wasd"], does: "turn the view" }, { input: ["click"], does: "use the weapon" }, { input: ["key:1", "key:2", "key:3"], does: "pick a weapon" }, { input: ["key:R"], does: "restart" }],
    touch: [{ input: ["tap"], does: "use the weapon" }],
  },
};

export default meta;
