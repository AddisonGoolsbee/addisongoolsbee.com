import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "reel-snap",
  title: "Reel Snap",
  unit: "coins",
  accent: palette.portal,
  legend: {
    goal: "Stop each reel on the gold line. Line up three of a picture.",
    keys: [
      { input: ["space", "z"], does: "spin, then stop" },
      { input: ["arrows", "wasd"], does: "change the bet" },
      { input: ["click"], does: "stop a reel" },
    ],
    touch: [{ input: ["tap"], does: "spin or stop" }],
  },
};

export default meta;
