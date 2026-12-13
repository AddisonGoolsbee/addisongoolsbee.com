import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "headstrong",
  title: "Headstrong",
  accent: "#a26bff",
  frame: "/arcade-games/headstrong/index.html",
  optional: true,
  legend: {
    goal: "Get through every door, head first.",
    keys: [{ input: ["arrows"], does: "move" }, { input: ["space"], does: "jump" }, { input: ["key:F"], does: "throw your head" }],
    touch: [{ input: ["stick"], does: "move" }],
  },
};

export default meta;
