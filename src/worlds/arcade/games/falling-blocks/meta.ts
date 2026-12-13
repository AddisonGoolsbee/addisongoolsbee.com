import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "falling-blocks",
  title: "Falling Blocks",
  accent: "#ff8f5a",
  frame: "/arcade-games/falling-blocks/index.html?reload=1",
  optional: true,
  legend: {
    goal: "Dodge the falling blocks for as long as you can.",
    keys: [{ input: ["arrows", "wasd"], does: "move" }],
    touch: [{ input: ["drag"], does: "move" }],
  },
};

export default meta;
