import type { ArcadeMeta } from "../../types";
import { readMasterpiece } from "./keep";

const meta: ArcadeMeta = {
  id: "jugs",
  title: "Jugs",
  unit: "points",
  accent: "#6fb8ff",
  showcase: (storage) => {
    const best = readMasterpiece(storage);
    return best && { title: best.placard.title, caption: `“${best.placard.critic}”`, image: best.image };
  },
  legend: {
    goal: "Stack the jugs into a sculpture that stands through the wind.",
    keys: [{ input: ["drag"], does: "move the jug" }, { input: ["arrows"], does: "steer" }, { input: ["right-click", "wheel"], does: "turn the jug" }, { input: ["click"], does: "drop" }],
    touch: [{ input: ["drag"], does: "move the jug" }, { input: ["button:\u21bb"], does: "turn" }, { input: ["button:Exhibit"], does: "show it" }],
  },
};

export default meta;
