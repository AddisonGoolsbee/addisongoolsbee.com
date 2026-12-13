import { pocket } from "../../../src/pocket";
import type { Thing } from "./things";

const drop = (p: Parameters<NonNullable<Thing["then"]>>[0], w: Parameters<NonNullable<Thing["then"]>>[1]) => {
  p.key("KeyQ", true);
  w.tick();
  p.key("KeyQ", false);
  w.wait(0.3);
};

export const MOON_THINGS: Thing[] = [
  { id: "dust", how: "use", changes: "the pocket gains moon dust", done: () => pocket.has("moon-dust") },
  { id: "mast", how: "use", changes: "the flag goes up the lamp post", done: (p) => p.status!().flag === "mast" },
  { id: "flag", how: "use", after: "mast", changes: "the flag comes back to your hand", done: (p) => p.status!().flag === "held" },
  { id: /^rock-\d+$/, how: "use", changes: "the rock is in your hands", done: (p) => p.status!().held === "rock", then: drop },
  { id: /^jug-\d+$/, how: "use", changes: "the jug is in your hands", done: (p) => p.status!().held === "jug", then: drop },
  { id: "wheel", how: "grip", changes: "the hatch unlocks and swings open", done: (p) => p.status!().hatch !== "closed" },
  { id: "line-foot", how: "use", changes: "the fly line carries you up to the loft", done: (p) => p.status!().place === "loft" && p.status!().mode === "play" },
  { id: "line-top", how: "use", after: "line-foot", changes: "the fly line carries you back down to the rope foot", done: (p) => p.status!().place === "rope" && p.status!().mode === "play" },
];
