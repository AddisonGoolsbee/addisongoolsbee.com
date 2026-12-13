import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "orange-addison",
  title: "Orange Addison",
  accent: "#ff9f1c",
  frame: "/arcade-games/orange-addison/index.html",
  optional: true,
  legend: {
    goal: "Steer through each level.",
    keys: [{ input: ["click"], does: "hold and move the mouse to turn" }],
    touch: [{ input: ["drag"], does: "turn" }],
  },
};

export default meta;
