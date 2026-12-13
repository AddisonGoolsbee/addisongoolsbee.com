import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "hopspire",
  title: "Hopspire",
  unit: "metres",
  accent: palette.lagoon,
  legend: {
    goal: "Pogo up the spire. Hold to wind the spring, let go to hop.",
    keys: [{ input: ["space", "arrows"], does: "hold to wind, release to hop" }, { input: ["key:A", "key:D"], does: "lean" }, { input: ["click"], does: "hold to wind, aim with the mouse" }],
    touch: [{ input: ["hold"], does: "right half: wind" }, { input: ["drag"], does: "left half: lean" }],
  },
};

export default meta;
