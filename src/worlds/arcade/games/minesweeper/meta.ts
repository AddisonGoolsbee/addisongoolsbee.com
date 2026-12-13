import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "minesweeper",
  title: "Minesweeper",
  unit: "seconds",
  order: "low",
  accent: "#ff4d6d",
  frame: "/arcade-games/minesweeper/index.html",
  showcase: () => ({ title: "Minesweeper by Tejas Wavde", caption: "" }),
  legend: {
    goal: "Open every safe square. Numbers count the mines next door.",
    keys: [{ input: ["click"], does: "open" }, { input: ["right-click"], does: "flag" }],
    touch: [{ input: ["tap"], does: "open" }, { input: ["hold"], does: "flag" }],
  },
};

export default meta;
