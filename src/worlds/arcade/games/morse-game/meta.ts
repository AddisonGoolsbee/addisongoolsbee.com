import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "morse-game",
  title: "Morse Game",
  accent: "#7fe283",
  frame: "/arcade-games/morse-game/index.html",
  legend: {
    goal: "Answer each letter with its morse code, or each code with its letter.",
    keys: [{ input: ["key:."], does: "dot" }, { input: ["key:-"], does: "dash" }, { input: ["enter"], does: "answer" }],
    touch: [{ input: ["button:dot"], does: "dot" }, { input: ["button:dash"], does: "dash" }, { input: ["button:enter"], does: "answer" }],
  },
};

export default meta;
