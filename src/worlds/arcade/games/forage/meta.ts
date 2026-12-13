import type { ArcadeMeta } from "../../types";

const meta: ArcadeMeta = {
  id: "forage",
  title: "Forage",
  unit: "g",
  accent: "#e8a33d",
  sharedAudio: true,
  legend: {
    goal: "Gather what you can before dark, then get home.",
    keys: [{ input: ["wasd"], does: "walk" }, { input: ["mouse"], does: "look" }, { input: ["click"], does: "pick up" }, { input: ["key:C"], does: "crouch" }],
    touch: [{ input: ["stick"], does: "walk" }, { input: ["drag"], does: "look" }, { input: ["tap"], does: "pick up" }],
  },
};

export default meta;
