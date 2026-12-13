import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "flinch",
  title: "Flinch",
  unit: "wins",
  accent: palette.gold,
  legend: {
    goal: "Draw the moment the signal flashes. Draw early and you lose.",
    keys: [{ input: ["space", "enter"], does: "draw" }, { input: ["arrows"], does: "draw" }],
    touch: [{ input: ["tap"], does: "draw" }],
  },
};

export default meta;
