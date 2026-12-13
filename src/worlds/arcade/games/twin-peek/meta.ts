import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "twin-peek",
  title: "Twin Peek",
  unit: "coins",
  accent: palette.crystal,
  legend: {
    goal: "Remember the board, then find every pair. Fewer misses pay more.",
    keys: [
      { input: ["arrows", "wasd"], does: "move or bet" },
      { input: ["space", "z"], does: "deal or turn" },
      { input: ["click"], does: "turn a card" },
    ],
    touch: [{ input: ["tap"], does: "turn a card" }],
  },
};

export default meta;
