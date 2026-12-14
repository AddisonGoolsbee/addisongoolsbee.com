import { pocket } from "../../../src/pocket";
import { FIND } from "../../../src/worlds/moon/finds/defs";
import { lockOpen } from "../../../src/pocket/locks";
import { holdKey } from "../kit/keys";
import type { Thing } from "./things";

const drop = (p: Parameters<NonNullable<Thing["then"]>>[0], w: Parameters<NonNullable<Thing["then"]>>[1]) => {
  p.key("KeyQ", true);
  w.tick();
  p.key("KeyQ", false);
  w.wait(0.3);
};

const away = () => pocket.hold(null);

export const MOON_THINGS: Thing[] = [
  { id: "lock:moon-hatch", how: "use", changes: "with the Hatch Key in hand the padlock opens and drops off the wheel", start: () => void holdKey("moon-hatch"), done: () => lockOpen("moon-hatch"), then: away },
  { id: "lock:moon-pad", how: "use", changes: "with the Launch Key in hand the padlock opens and drops off the pad ring", start: () => void holdKey("moon-pad"), done: () => lockOpen("moon-pad"), then: away },
  { id: "lock:moon-loft", how: "use", gated: "the padlock on the loft door leaf, tried through the stage-door leaf", changes: "with the Brass Key in hand the loft door opens", done: () => lockOpen("moon-loft") },
  { id: "dust", how: "use", changes: "the pocket gains moon dust", done: () => pocket.has("moon-dust") },
  { id: "mast", how: "use", changes: "the flag goes up the lamp post", done: (p) => p.status!().flag === "mast" },
  { id: "flag", how: "use", after: "mast", changes: "the flag comes back to your hand", done: (p) => p.status!().flag === "held" },
  { id: /^rock-\d+$/, how: "use", changes: "the rock is in your hands", done: (p) => p.status!().held === "rock", then: drop },
  { id: /^jug-\d+$/, how: "use", changes: "the jug is in your hands", done: (p) => p.status!().held === "jug", then: drop },
  { id: "wheel", how: "grip", after: "lock:moon-hatch", changes: "the hatch unlocks and swings open", done: (p) => p.status!().hatch !== "closed" },
  { id: "line-foot", how: "use", changes: "the fly line carries you up to the loft", done: (p) => p.status!().place === "loft" && p.status!().mode === "play" },
  { id: "stage-door", how: "use", after: "line-foot", changes: "with the Brass Key in hand the door unlocks and swings open, without it the leaf and its padlock rattle", start: () => void (pocket.give(FIND.key), holdKey("moon-loft")), done: () => pocket.found(FIND.door), then: away },
  { id: "top-billing", how: "use", after: "stage-door", changes: "the pocket gains the Top Billing star", done: () => pocket.has(FIND.star) },
  { id: "price-tag", how: "use", after: "line-foot", changes: "the pocket gains the price tag", done: () => pocket.has(FIND.tag) },
  { id: /^corner-\d$/, how: "use", after: "price-tag", changes: "the corner bulb on the back of the sign lights and stays lit", done: (_p, _w, id) => (window as unknown as { __moon: { finds(): { each: boolean[] } } }).__moon.finds().each[Number(id.slice(-1))] },
  { id: "neighbor-door", how: "use", gated: "the neighbor's story decides whether a knock opens a talk, walked through in the neighbor e2e", changes: "you knock, and a talk bubble opens when the story has a line ready", done: () => false },
  { id: "neighbor-intercom", how: "use", gated: "the neighbor's story decides whether a buzz opens a talk, walked through in the neighbor e2e", changes: "the intercom buzzes and glows, and a talk bubble opens when the story has a line ready", done: () => false },
  { id: "line-top", how: "use", after: "line-foot", changes: "the fly line carries you back down to the rope foot", done: (p) => p.status!().place === "rope" && p.status!().mode === "play" },
];
