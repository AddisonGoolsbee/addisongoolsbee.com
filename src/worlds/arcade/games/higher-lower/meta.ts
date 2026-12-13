import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "higher-lower",
  title: "Higher Lower",
  unit: "coins",
  accent: palette.lagoon,
  key: "lighthouse-edge",
  legend: {
    goal: "Call each next card higher or lower. Bank the pot before you miss.",
    keys: [
      { input: ["arrows", "wasd"], does: "call or bet" },
      { input: ["space", "z"], does: "deal or bank" },
      { input: ["click"], does: "press a button" },
    ],
    touch: [{ input: ["tap"], does: "press a button" }],
  },
};

export default meta;
