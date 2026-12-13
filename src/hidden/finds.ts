import { pocket } from "../pocket";
import type { Defs, ItemDef } from "../pocket/types";
import { SPOT, SPOTS } from "./catalog";

export const findId = (spot: string) => `hidden-${spot}`;

export const EVERYWHERE = "hidden-everywhere";

export const findFor = (spot: string): ItemDef => {
  const s = SPOT[spot];
  if (!s) throw new Error(`no hidden spot ${spot}`);
  return { id: findId(spot), name: s.find.name, blurb: s.find.blurb, model: s.find.model };
};

export const hiddenDefs: Defs = {
  items: SPOTS.map((s) => findFor(s.id)),
  unlocks: [{ id: EVERYWHERE, name: "Nowhere Left", blurb: "Stood everywhere nobody was supposed to stand.", model: { shape: "ring", color: "#ffcf3f", accent: "#115e59" } }],
};

pocket.register(hiddenDefs);
