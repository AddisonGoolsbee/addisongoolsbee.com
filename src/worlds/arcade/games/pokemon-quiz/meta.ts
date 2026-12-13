import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "pokemon-quiz",
  title: "Name All 809",
  accent: "#8f55e8",
  frame: "/arcade-games/pokemon-quiz/index.html",
  legend: {
    goal: "Name every Pokémon you can.",
    keys: [{ input: ["key:A-Z"], does: "type a name" }, { input: ["enter"], does: "answer" }],
    touch: [{ input: ["tap"], does: "type a name" }],
  },
};

export default meta;
