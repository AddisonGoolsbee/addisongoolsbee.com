import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "hold-five",
  title: "Hold Five",
  unit: "coins",
  accent: palette.gold,
  legend: {
    goal: "Make the best five card hand against the house.",
    keys: [{ input: ["key:1", "key:2", "key:3", "key:4", "key:5"], does: "hold a card" }, { input: ["space", "enter"], does: "deal or draw" }, { input: ["key:B", "arrows"], does: "raise the bet" }],
    touch: [{ input: ["tap"], does: "hold a card or a button" }],
  },
};

export default meta;
