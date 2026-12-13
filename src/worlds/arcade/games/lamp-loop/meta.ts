import { palette } from "../../../../palette";
import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "lamp-loop",
  title: "Lamp Loop",
  unit: "coins",
  accent: palette.berry,
  legend: {
    goal: "Bet on where the light stops around the ring of lamps.",
    keys: [{ input: ["click"], does: "place a coin" }, { input: ["key:1", "key:2", "key:3"], does: "pick a bet" }, { input: ["space", "enter"], does: "go" }, { input: ["key:X"], does: "clear the bets" }],
    touch: [{ input: ["tap"], does: "place a coin or a button" }],
  },
};

export default meta;
