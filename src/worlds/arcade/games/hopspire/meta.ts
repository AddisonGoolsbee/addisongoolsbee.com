import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "hopspire",
  title: "Hopspire",
  unit: "metres",
  accent: palette.lagoon,
  legend: {
    goal: "Hold to wind the spring, let go to hop. Ring the bell; lit lanterns catch falls.",
    keys: [
      { input: ["space", "z"], does: "hold to wind" },
      { input: ["arrows", "wasd"], does: "lean, even mid-air" },
      { input: ["mouse"], does: "aim the stick" },
      { input: ["click"], does: "hold to wind" },
    ],
    touch: [
      { input: ["hold"], does: "right side winds" },
      { input: ["drag"], does: "left side leans" },
    ],
  },
};

export default meta;
