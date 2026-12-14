import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "skyfork",
  title: "Skyfork",
  unit: "sparks",
  accent: palette.crystal,
  legend: {
    goal: "Beat the rival to the sparks. Air catches count double. Strikes stun.",
    keys: [
      { input: ["left-right", "wasd"], does: "run" },
      { input: ["space", "z"], does: "jump" },
      { input: ["x", "shift"], does: "dash" },
    ],
    touch: [
      { input: ["hold"], does: "left side: run" },
      { input: ["tap"], does: "right side: jump" },
      { input: ["button:Dash"], does: "dash" },
    ],
  },
};

export default meta;
