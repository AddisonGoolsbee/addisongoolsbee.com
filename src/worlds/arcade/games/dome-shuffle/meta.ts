import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "dome-shuffle",
  title: "Dome Shuffle",
  unit: "coins",
  accent: palette.go,
  legend: {
    goal: "Follow the gem under the domes. Double the pot or take it.",
    keys: [{ input: ["key:1", "key:2", "key:3"], does: "pick a dome" }, { input: ["space", "enter"], does: "play or double" }, { input: ["key:T"], does: "take the pot" }],
    touch: [{ input: ["tap"], does: "pick a dome or a button" }],
  },
};

export default meta;
