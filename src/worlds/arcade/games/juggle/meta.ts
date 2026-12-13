import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "juggle",
  title: "Juggle",
  unit: "points",
  accent: palette.berry,
  legend: {
    goal: "Catch each ball in the hand it falls to. A drop costs one of three hearts.",
    keys: [{ input: ["arrows", "wasd"], does: "left or right hand" }, { input: ["space"], does: "start" }],
    touch: [{ input: ["tap"], does: "tap a side to catch" }],
  },
};

export default meta;
