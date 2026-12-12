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
};

export default meta;
