import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "echo",
  title: "Echo",
  unit: "notes",
  accent: palette.plum,
  legend: {
    goal: "Listen to the bells, then play the same phrase back. More bells join.",
    keys: [
      { input: ["arrows", "wasd"], does: "ring a bell" },
      { input: ["space"], does: "start" },
    ],
    touch: [{ input: ["tap"], does: "ring a bell" }],
  },
};

export default meta;
