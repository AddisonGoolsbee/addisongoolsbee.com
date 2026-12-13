import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "morse-game",
  title: "Morse",
  unit: "letters",
  accent: "#7fe283",
  legend: {
    goal: "Key the morse code for each letter before it reaches the lighthouse.",
    keys: [
      { input: ["z"], does: "dot" },
      { input: ["x"], does: "dash" },
      { input: ["space"], does: "tap dot, hold dash" },
    ],
    touch: [
      { input: ["button:dot"], does: "dot" },
      { input: ["button:dash"], does: "dash" },
    ],
  },
};

export default meta;
