import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "tidewarden",
  title: "Tidewarden",
  unit: "points",
  accent: palette.crystal,
  fill: true,
  legend: {
    goal: "Stand in beacons to light them. Shards raise your multiplier. Keep your hull.",
    keys: [
      { input: ["wasd", "arrows"], does: "move" },
      { input: ["mouse"], does: "aim" },
      { input: ["click", "space"], does: "hold to fire" },
      { input: ["x"], does: "bomb" },
    ],
    touch: [
      { input: ["stick"], does: "left: move" },
      { input: ["stick"], does: "right: aim, fire" },
      { input: ["button:Bomb"], does: "bomb" },
    ],
  },
};

export default meta;
