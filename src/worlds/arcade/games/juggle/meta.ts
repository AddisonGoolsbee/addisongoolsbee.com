import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "juggle",
  title: "Juggle",
  unit: "points",
  accent: palette.berry,
  legend: {
    goal: "Keep every ball in the air. Catch each one in the hand it falls to.",
    keys: [{ input: ["arrows"], does: "left or right hand" }, { input: ["key:A", "key:D"], does: "left or right hand" }, { input: ["key:P"], does: "pause" }],
    touch: [{ input: ["tap"], does: "tap a side to catch" }],
  },
};

export default meta;
