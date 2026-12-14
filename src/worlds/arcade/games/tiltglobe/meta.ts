import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "tiltglobe",
  title: "Tiltglobe",
  unit: "points",
  accent: palette.lagoon,
  fill: true,
  legend: {
    goal: "Tilt the globe to roll the ball through each numbered gate to the cup.",
    keys: [
      { input: ["arrows", "wasd"], does: "tilt" },
      { input: ["drag"], does: "tilt" },
      { input: ["space"], does: "roll, resume" },
      { input: ["x"], does: "back to the last gate" },
      { input: ["key:1", "key:2", "key:3"], does: "track" },
    ],
    touch: [
      { input: ["drag"], does: "tilt the globe" },
      { input: ["button:Tilt"], does: "steer by tilting the phone" },
      { input: ["button:Back"], does: "back to the last gate" },
      { input: ["tap"], does: "roll, resume" },
    ],
  },
};

export default meta;
