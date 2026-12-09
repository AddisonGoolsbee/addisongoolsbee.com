import type { ArcadeMeta } from "../../types";
import { readMasterpiece } from "./keep";

const meta: ArcadeMeta = {
  id: "jugs",
  title: "Jugs",
  tagline: "Stack five gallon water jugs into gallery sculpture. Then the wind gets a vote.",
  controls: "Click to drop, scroll or Q/E to turn, Enter to exhibit",
  touchControls: "Drag to aim, lift to drop, ↻ turns. Exhibit when it is art.",
  unit: "points",
  accent: "#6fb8ff",
  showcase: (storage) => {
    const best = readMasterpiece(storage);
    return best && { title: best.placard.title, caption: `“${best.placard.critic}”`, image: best.image };
  },
};

export default meta;
