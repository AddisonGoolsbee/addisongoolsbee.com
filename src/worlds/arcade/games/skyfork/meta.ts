import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "skyfork",
  title: "Skyfork",
  unit: "sparks",
  accent: palette.crystal,
  legend: {
    goal: "Beat your rival to the sparks the lightning sheds. A strike stuns you.",
    keys: [
      { input: ["arrows", "wasd"], does: "run" },
      { input: ["space", "z"], does: "dash" },
    ],
    touch: [
      { input: ["hold"], does: "run that way" },
      { input: ["button:Dash"], does: "dash" },
    ],
  },
};

export default meta;
