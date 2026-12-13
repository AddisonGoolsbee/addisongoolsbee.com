import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "hold-five",
  title: "Hold Five",
  unit: "coins",
  accent: palette.gold,
  legend: {
    goal: "Beat the house's five cards. Raise when your hand is strong.",
    keys: [
      { input: ["arrows", "wasd"], does: "pick, hold, bet" },
      { input: ["space", "z"], does: "deal or draw" },
      { input: ["x"], does: "raise" },
      { input: ["click"], does: "hold a card" },
    ],
    touch: [{ input: ["tap"], does: "hold a card" }, { input: ["button:Raise"], does: "raise" }],
  },
};

export default meta;
